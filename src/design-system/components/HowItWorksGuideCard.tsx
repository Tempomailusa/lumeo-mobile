import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import Video, {ResizeMode, SelectedTrackType, type VideoRef} from 'react-native-video';
import {Play, Pause, RotateCcw, Volume2, VolumeX} from 'lucide-react-native';
import {useLumeoTheme} from '../ThemeProvider';
import {settingsStorage} from '../../engine/storage/settingsStore';

const GUIDE_VIDEO = require('../../../assets/guide/how-it-works.mp4');

export type GuideLangCode = 'en' | 'hi' | 'ta' | 'es';

export const GUIDE_LANGUAGES: Array<{
  code: GuideLangCode;
  trackIndex: number;
  label: string;
  playBtn: string;
  segments: string[];
  durationSec: number;
}> = [
  {
    code: 'en',
    trackIndex: 0,
    label: 'English',
    playBtn: 'Play How It Works',
    durationSec: 36.02,
    segments: [
      'Welcome to Lumeo, your private glass cinema for movies, series, and Live TV.',
      'Step 1: Open Sources, type "lumeo" or paste a repo link, and sync your catalog in one tap.',
      'Step 2: In the player, open Audio to switch Hindi, English, or other available languages, or change servers.',
      'Step 3: Tap Download to save movies offline with clean names directly into your Gallery and File Manager.',
      'Step 4: Explore Live TV channels anytime — tap Continue or Skip to add your first source.',
    ],
  },
  {
    code: 'hi',
    trackIndex: 1,
    label: 'हिन्दी',
    playBtn: 'गाइड चलाएं (How It Works)',
    durationSec: 42.07,
    segments: [
      'ल्यूमियो में आपका स्वागत है — मूवीज़, वेब सीरीज़ और लाइव टीवी देखने के लिए आपका स्मार्ट ऐप।',
      'पहला कदम: सोर्स जोड़ने के लिए "lumeo" टाइप करें या रेपो लिंक डालकर एक टैप में कैटलॉग लोड करें।',
      'दूसरा कदम: वीडियो चलाते समय प्लेयर में Audio खोलकर हिंदी, इंग्लिश या अन्य भाषा और सर्वर बदलें।',
      'तीसरा कदम: कोई भी मूवी डाउनलोड करें — वह साफ नाम के साथ सीधे आपकी फोन गैलरी और फाइल मैनेजर में सेव होगी।',
      'लाइव टीवी चैनल्स भी देखें। शुरू करने के लिए Continue या Skip दबाकर अपना पहला सोर्स जोड़ें।',
    ],
  },
  {
    code: 'ta',
    trackIndex: 2,
    label: 'தமிழ்',
    playBtn: 'வழிகாட்டியை இயக்கு',
    durationSec: 37.61,
    segments: [
      'லுமியோவிற்கு வரவேற்கிறோம் — திரைப்படங்கள், தொடர்கள் மற்றும் நேரலை டிவி பார்க்கும் உங்கள் தளம்.',
      'படி 1: சோர்ஸ் பக்கத்தில் "lumeo" என தட்டச்சு செய்து ஒரே தட்டில் தொகுப்பை இணைக்கவும்.',
      'படி 2: பிளேயரில் Audio திறந்து தமிழ், ஹிந்தி அல்லது ஆங்கிலம் மற்றும் சர்வரை உடனே மாற்றலாம்.',
      'படி 3: படங்களை பதிவிறக்கம் செய்தால் அவை தெளிவான பெயருடன் நேரடியாக கேலரி மற்றும் பைல் மேனேஜரில் சேமிக்கப்படும்.',
      'நேரலை டிவி சேனல்களையும் பார்க்கலாம் — சோர்ஸ் சேர்க்க Continue அல்லது Skip தட்டவும்.',
    ],
  },
  {
    code: 'es',
    trackIndex: 3,
    label: 'Español',
    playBtn: 'Ver Cómo Funciona',
    durationSec: 30.26,
    segments: [
      'Bienvenido a Lumeo, tu cine privado para películas, series y televisión en vivo.',
      'Paso 1: Abre Fuentes, escribe "lumeo" o pega un enlace para sincronizar tu catálogo.',
      'Paso 2: En el reproductor, abre Audio para cambiar al instante entre español, inglés o hindi.',
      'Paso 3: Al descargar una película, se guarda con nombre limpio directo en tu Galería.',
      'Disfruta también canales en vivo — toca Continuar o Saltar para agregar tu fuente.',
    ],
  },
];

interface HowItWorksGuideCardProps {
  autoPlay?: boolean;
  onFinishGuide?: () => void;
}

export const HowItWorksGuideCard: React.FC<HowItWorksGuideCardProps> = ({
  autoPlay = false,
  onFinishGuide,
}) => {
  const theme = useLumeoTheme();
  const videoRef = useRef<VideoRef>(null);
  const [lang, setLang] = useState<GuideLangCode>(() => {
    const saved = settingsStorage.getOnboardingGuideLang();
    return saved === 'hi' || saved === 'ta' || saved === 'es' ? saved : 'en';
  });
  const [playing, setPlaying] = useState(autoPlay);
  const [muted, setMuted] = useState(false);
  const [positionSec, setPositionSec] = useState(0);
  const [ended, setEnded] = useState(false);

  const activeLang = useMemo(
    () => GUIDE_LANGUAGES.find(l => l.code === lang) || GUIDE_LANGUAGES[0],
    [lang],
  );

  const activeSegment = useMemo(() => {
    const frac = Math.min(0.999, Math.max(0, positionSec / Math.max(1, activeLang.durationSec)));
    const idx = Math.min(
      activeLang.segments.length - 1,
      Math.floor(frac * activeLang.segments.length),
    );
    return {index: idx, text: activeLang.segments[idx]};
  }, [positionSec, activeLang]);

  useEffect(() => {
    settingsStorage.setOnboardingGuideLang(lang);
  }, [lang]);

  const handleSelectLanguage = (code: GuideLangCode) => {
    setLang(code);
    if (ended) {
      setEnded(false);
      videoRef.current?.seek(0);
    }
    setPlaying(true);
  };

  const handleTogglePlay = () => {
    if (ended) {
      setEnded(false);
      setPositionSec(0);
      videoRef.current?.seek(0);
      setPlaying(true);
    } else {
      setPlaying(p => !p);
    }
  };

  return (
    <View style={{gap: 10}}>
      {/* Multi-Language Switcher Pills */}
      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center'}}>
        {GUIDE_LANGUAGES.map(item => {
          const selected = item.code === lang;
          return (
            <Pressable
              key={item.code}
              onPress={() => handleSelectLanguage(item.code)}
              style={{
                paddingHorizontal: 11,
                paddingVertical: 6,
                borderRadius: 14,
                backgroundColor: selected ? theme.amberEnd : theme.glass,
                borderWidth: 1,
                borderColor: selected ? theme.amberEnd : theme.border,
              }}>
              <Text
                style={{
                  color: selected ? theme.amberInk : theme.text,
                  fontSize: 12,
                  fontWeight: '800',
                }}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Motion Graphics Explainer Video Stage */}
      <View
        style={{
          width: '100%',
          aspectRatio: 16 / 9,
          borderRadius: 20,
          overflow: 'hidden',
          backgroundColor: '#0B0C10',
          borderWidth: 1,
          borderColor: theme.topHighlight,
          position: 'relative',
        }}>
        <Video
          ref={videoRef}
          source={GUIDE_VIDEO}
          paused={!playing}
          muted={muted}
          repeat={false}
          resizeMode={ResizeMode.CONTAIN}
          selectedAudioTrack={{
            type: SelectedTrackType.INDEX,
            value: String(activeLang.trackIndex),
          }}
          onProgress={p => setPositionSec(Math.max(0, p?.currentTime || 0))}
          onEnd={() => {
            setPlaying(false);
            setEnded(true);
            onFinishGuide?.();
          }}
          style={{width: '100%', height: '100%'}}
        />

        {/* Tap overlay for Play / Pause */}
        <Pressable
          onPress={handleTogglePlay}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: playing ? 'transparent' : 'rgba(11,12,16,0.44)',
          }}>
          {!playing ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 24,
                backgroundColor: theme.amberEnd,
              }}>
              {ended ? (
                <RotateCcw size={16} color={theme.amberInk} strokeWidth={2.5} />
              ) : (
                <Play size={16} color={theme.amberInk} fill={theme.amberInk} />
              )}
              <Text style={{color: theme.amberInk, fontSize: 13.5, fontWeight: '800'}}>
                {ended ? 'Replay Guide' : activeLang.playBtn}
              </Text>
            </View>
          ) : null}
        </Pressable>

        {/* Bottom Mini Controls while playing */}
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            right: 8,
            bottom: 8,
            flexDirection: 'row',
            gap: 6,
          }}>
          <Pressable
            hitSlop={6}
            onPress={handleTogglePlay}
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: 'rgba(11,12,16,0.78)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.2)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {playing ? <Pause size={13} color="#FFF" /> : <Play size={13} color="#FFF" fill="#FFF" />}
          </Pressable>
          <Pressable
            hitSlop={6}
            onPress={() => setMuted(m => !m)}
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: 'rgba(11,12,16,0.78)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.2)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {muted ? <VolumeX size={13} color="#FFF" /> : <Volume2 size={13} color="#FFF" />}
          </Pressable>
        </View>
      </View>

      {/* Synced Narration Script Subtitle Card */}
      <View
        style={{
          paddingHorizontal: 13,
          paddingVertical: 10,
          borderRadius: 16,
          backgroundColor: theme.glass,
          borderWidth: 1,
          borderColor: theme.border,
        }}>
        <Text
          style={{
            color: theme.amberEnd,
            fontSize: 10.5,
            fontWeight: '800',
            marginBottom: 3,
            letterSpacing: 0.4,
          }}>
          SCRIPT · STEP {activeSegment.index + 1} OF {activeLang.segments.length} ({activeLang.label})
        </Text>
        <Text style={{color: theme.text, fontSize: 12.5, lineHeight: 18, fontWeight: '600'}}>
          {activeSegment.text}
        </Text>
      </View>
    </View>
  );
};
