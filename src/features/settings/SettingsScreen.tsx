import React, {useState} from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {FadeInDown} from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  ChevronRight,
  Cloud,
  Database,
  Download,
  Globe,
  Layers,
  Palette,
  Play,
  RefreshCw,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  UserCheck,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {GlassToggle} from '../../design-system/components/GlassToggle';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme, useThemeStore} from '../../design-system/ThemeProvider';
import {ACCENT_PRESETS, type AccentName} from '../../design-system/tokens';
import {toggleByeDpi} from '../../engine/network/byeDpiService';
import {DOH_PRESETS, setDohPreset} from '../../engine/network/dohService';
import {toggleWarp} from '../../engine/network/warpService';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {cacheStorage} from '../../engine/storage/mmkv';
import {useProfilesStore} from '../../engine/storage/profilesStore';
import {settingsStorage, type DohPreset} from '../../engine/storage/settingsStore';

interface SettingsScreenProps {
  onOpenProviders: () => void;
  onOpenDownloadSettings: () => void;
  onOpenProfiles: () => void;
}

const DOH_ORDER: DohPreset[] = ['cloudflare', 'google', 'quad9', 'adguard', 'off'];
const LANG_OPTIONS = ['auto', 'en', 'hi', 'ta', 'te', 'ja'] as const;
const ACCENT_LIST = Object.values(ACCENT_PRESETS);

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onOpenProviders,
  onOpenDownloadSettings,
  onOpenProfiles,
}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const {mode, accentName, setMode, setAccentName} = useThemeStore();
  const {activeValue, setActive, getVisibleProviders} = useProviderStore();
  const activeProfile = useProfilesStore(s =>
    s.profiles.find(p => p.id === s.activeProfileId) || s.profiles[0],
  );
  const visibleProviders = getVisibleProviders();

  const [query, setQuery] = useState('');
  const [warp, setWarp] = useState(() => settingsStorage.isWarpEnabled());
  const [byedpi, setByedpi] = useState(() => settingsStorage.isByeDpiEnabled());
  const [doh, setDoh] = useState<DohPreset>(() => settingsStorage.getDohPreset());
  const [hideAdult, setHideAdult] = useState(() => settingsStorage.isHideAdultProviders());
  const [autoUpd, setAutoUpd] = useState(() => settingsStorage.isAutoUpdateProviders());
  const [haptic, setHaptic] = useState(() => settingsStorage.isHapticEnabled());
  const [holdPrev, setHoldPrev] = useState(() => settingsStorage.isHoldPreviewEnabled());
  const [autoNext, setAutoNext] = useState(() => settingsStorage.isAutoNextEnabled());
  const [audioLang, setAudioLang] = useState(() => settingsStorage.getPreferredAudioLang());
  const [subLang, setSubLang] = useState(() => settingsStorage.getPreferredSubLang());

  const matches = (label: string) =>
    !query.trim() || label.toLowerCase().includes(query.trim().toLowerCase());

  const iconBoxStyle = {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.glassStrong,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };

  return (
    <AmbientCanvas>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 18,
          paddingBottom: 132,
        }}>
        <Text
          style={{
            color: theme.text,
            fontSize: 34,
            fontWeight: '800',
            letterSpacing: -0.9,
            marginBottom: 16,
          }}>
          Settings
        </Text>

        {/* Search Settings */}
        <GlassSurface
          radius={26}
          style={{
            height: 50,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            marginBottom: 20,
          }}>
          <Search size={18} color={theme.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search settings"
            placeholderTextColor={theme.muted}
            style={{flex: 1, color: theme.text, fontSize: 16, fontWeight: '600'}}
          />
        </GlassSurface>

        {/* Content Provider Quick Switch */}
        {!query.trim() ? (
          <Animated.View entering={FadeInDown.duration(300)}>
            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 10, marginLeft: 4}}>
              Content provider
            </Text>
            {visibleProviders.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{marginHorizontal: -18, marginBottom: 12}}
                contentContainerStyle={{paddingHorizontal: 18, gap: 10}}>
                {visibleProviders.map(p => {
                  const on = p.value === activeValue;
                  return (
                    <AnimatedPressable
                      key={p.value}
                      scaleTo={0.95}
                      onPress={() => {
                        setActive(p.value);
                        showToast(`Source: ${p.display_name}`);
                      }}
                      style={{
                        width: 98,
                        height: 76,
                        borderRadius: 20,
                        backgroundColor: on ? theme.accentSoft : theme.glass,
                        borderWidth: on ? 1.5 : 1,
                        borderColor: on ? theme.amberEnd : theme.border,
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}>
                      {p.icon ? (
                        <Image source={{uri: p.icon}} style={{width: 28, height: 28, borderRadius: 8}} />
                      ) : (
                        <View
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 8,
                            backgroundColor: theme.glassStrong,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                          <Text style={{color: theme.text, fontWeight: '800'}}>
                            {p.display_name[0]}
                          </Text>
                        </View>
                      )}
                      <Text
                        numberOfLines={1}
                        style={{color: theme.text, fontSize: 12, fontWeight: '700', paddingHorizontal: 4}}>
                        {p.display_name}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <GlassSurface radius={26} style={{overflow: 'hidden'}}>
              <AnimatedPressable
                scaleTo={0.98}
                onPress={onOpenProviders}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}>
                  <Layers size={18} color={theme.text} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>
                    Provider Manager
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    Install, update, and add sources
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
            </GlassSurface>
          </Animated.View>
        ) : null}

        {/* Appearance & Accent Swatches */}
        {matches('Appearance Theme Dark Light Accent') ? (
          <Animated.View entering={FadeInDown.delay(40).duration(300)}>
            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 24, marginBottom: 10, marginLeft: 4}}>
              Appearance
            </Text>
            <GlassSurface radius={26} style={{padding: 14, gap: 14}}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 14}}>
                <View style={iconBoxStyle}>
                  <Palette size={18} color={theme.text} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Theme</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    {mode === 'light' ? 'Light frosted glass' : 'Dark obsidian glass'}
                  </Text>
                </View>
                <GlassSurface radius={18} style={{flexDirection: 'row', padding: 3, gap: 2}}>
                  {(['dark', 'light'] as const).map(m => (
                    <Pressable
                      key={m}
                      onPress={() => setMode(m)}
                      style={{
                        paddingHorizontal: 13,
                        height: 30,
                        borderRadius: 15,
                        backgroundColor: mode === m ? theme.navActiveBg : 'transparent',
                        justifyContent: 'center',
                      }}>
                      <Text
                        style={{
                          color: mode === m ? theme.navActiveText : theme.muted,
                          fontSize: 12,
                          fontWeight: '700',
                          textTransform: 'capitalize',
                        }}>
                        {m}
                      </Text>
                    </Pressable>
                  ))}
                </GlassSurface>
              </View>

              <View style={{height: 1, backgroundColor: theme.border}} />

              <View style={{gap: 10}}>
                <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                  <Text style={{color: theme.text, fontSize: 14.5, fontWeight: '700'}}>Accent</Text>
                  <Text style={{color: theme.muted, fontSize: 12, fontWeight: '600'}}>{accentName}</Text>
                </View>
                <View style={{flexDirection: 'row', gap: 12, alignItems: 'center', flexWrap: 'wrap'}}>
                  {ACCENT_LIST.map(preset => {
                    const selected = accentName === preset.name;
                    return (
                      <AnimatedPressable
                        key={preset.name}
                        scaleTo={0.9}
                        onPress={() => {
                          setAccentName(preset.name as AccentName);
                          showToast(`Accent: ${preset.name}`);
                        }}
                        style={{
                          padding: 3,
                          borderRadius: 20,
                          borderWidth: 2,
                          borderColor: selected ? theme.text : 'transparent',
                        }}>
                        <LinearGradient
                          colors={[preset.start, preset.end]}
                          start={{x: 0, y: 0}}
                          end={{x: 1, y: 1}}
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 15,
                            borderWidth: 1,
                            borderColor: 'rgba(255,255,255,0.2)',
                          }}
                        />
                      </AnimatedPressable>
                    );
                  })}
                </View>
              </View>
            </GlassSurface>
          </Animated.View>
        ) : null}

        {/* Network */}
        {(matches('WARP Mode') || matches('AntiDPI Mode') || matches('DNS over HTTPS')) ? (
          <Animated.View entering={FadeInDown.delay(80).duration(300)}>
            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 24, marginBottom: 10, marginLeft: 4}}>
              Network
            </Text>
            <GlassSurface radius={26} style={{overflow: 'hidden'}}>
              {matches('WARP Mode') ? (
                <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                  <View style={iconBoxStyle}>
                    <Cloud size={18} color={theme.text} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>WARP Mode</Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>Bypass ISP blocks with Cloudflare WARP</Text>
                  </View>
                  <GlassToggle
                    value={warp}
                    onValueChange={async v => {
                      setWarp(v);
                      if (v) setByedpi(false);
                      await toggleWarp(v);
                    }}
                  />
                </View>
              ) : null}

              {matches('AntiDPI Mode') ? (
                <>
                  <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                  <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                    <View style={iconBoxStyle}>
                      <Shield size={18} color={theme.text} />
                    </View>
                    <View style={{flex: 1}}>
                      <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>AntiDPI Mode</Text>
                      <Text style={{color: theme.muted, fontSize: 12}}>Bypass ISP blocking without VPN</Text>
                    </View>
                    <GlassToggle
                      value={byedpi}
                      onValueChange={async v => {
                        setByedpi(v);
                        if (v) setWarp(false);
                        await toggleByeDpi(v);
                      }}
                    />
                  </View>
                </>
              ) : null}

              {matches('DNS over HTTPS') ? (
                <>
                  <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                  <AnimatedPressable
                    scaleTo={0.98}
                    onPress={async () => {
                      const next = DOH_ORDER[(DOH_ORDER.indexOf(doh) + 1) % DOH_ORDER.length];
                      setDoh(next);
                      await setDohPreset(next);
                      showToast(`DNS: ${DOH_PRESETS[next].label}`);
                    }}
                    style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                    <View style={iconBoxStyle}>
                      <Globe size={18} color={theme.text} />
                    </View>
                    <View style={{flex: 1}}>
                      <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>DNS over HTTPS</Text>
                      <Text style={{color: theme.muted, fontSize: 12}}>{DOH_PRESETS[doh].label}</Text>
                    </View>
                    <ChevronRight size={18} color={theme.muted} />
                  </AnimatedPressable>
                </>
              ) : null}
            </GlassSurface>
          </Animated.View>
        ) : null}

        {/* Account & Downloads */}
        <Animated.View entering={FadeInDown.delay(120).duration(300)}>
          <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 24, marginBottom: 10, marginLeft: 4}}>
            Options
          </Text>
          <GlassSurface radius={26} style={{overflow: 'hidden'}}>
            {matches('Profiles PIN Lock') ? (
              <AnimatedPressable
                scaleTo={0.98}
                onPress={onOpenProfiles}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}>
                  <UserCheck size={18} color={theme.text} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Profiles & PIN Lock</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    Active: {activeProfile.name}{activeProfile.isKids ? ' · Kids Mode' : ''}
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
            ) : null}

            {matches('Downloads') ? (
              <>
                <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                <AnimatedPressable
                  scaleTo={0.98}
                  onPress={onOpenDownloadSettings}
                  style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                  <View style={iconBoxStyle}>
                    <Download size={18} color={theme.text} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Downloads</Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>Location, Wi-Fi only, speed & queue</Text>
                  </View>
                  <ChevronRight size={18} color={theme.muted} />
                </AnimatedPressable>
              </>
            ) : null}
          </GlassSurface>
        </Animated.View>

        {/* Playback & Preferences */}
        <Animated.View entering={FadeInDown.delay(160).duration(300)}>
          <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 24, marginBottom: 10, marginLeft: 4}}>
            Player & Preferences
          </Text>
          <GlassSurface radius={26} style={{overflow: 'hidden'}}>
            {matches('Preferred Audio Language') ? (
              <AnimatedPressable
                scaleTo={0.98}
                onPress={() => {
                  const next = LANG_OPTIONS[(LANG_OPTIONS.indexOf(audioLang as any) + 1) % LANG_OPTIONS.length];
                  setAudioLang(next);
                  settingsStorage.setPreferredAudioLang(next);
                  showToast(`Audio: ${next.toUpperCase()}`);
                }}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}>
                  <Play size={18} color={theme.text} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Preferred Audio Language</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>Auto-select: {audioLang.toUpperCase()}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
            ) : null}

            {matches('Preferred Subtitle Language') ? (
              <>
                <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                <AnimatedPressable
                  scaleTo={0.98}
                  onPress={() => {
                    const next = LANG_OPTIONS[(LANG_OPTIONS.indexOf(subLang as any) + 1) % LANG_OPTIONS.length];
                    setSubLang(next);
                    settingsStorage.setPreferredSubLang(next);
                    showToast(`Subtitles: ${next.toUpperCase()}`);
                  }}
                  style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                  <View style={iconBoxStyle}>
                    <Sparkles size={18} color={theme.text} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Preferred Subtitle Language</Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>Auto-select: {subLang.toUpperCase()}</Text>
                  </View>
                  <ChevronRight size={18} color={theme.muted} />
                </AnimatedPressable>
              </>
            ) : null}

            {matches('Hide 18+ providers') ? (
              <>
                <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                  <View style={iconBoxStyle}>
                    <Shield size={18} color={theme.text} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Hide 18+ providers</Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>Hide from browsing and Provider Manager</Text>
                  </View>
                  <GlassToggle
                    value={hideAdult}
                    onValueChange={v => {
                      setHideAdult(v);
                      settingsStorage.setHideAdultProviders(v);
                      useProviderStore.getState().refresh();
                    }}
                  />
                </View>
              </>
            ) : null}

            {matches('Auto update providers') ? (
              <>
                <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                  <View style={iconBoxStyle}>
                    <RefreshCw size={18} color={theme.text} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Auto update providers</Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>Install updates automatically</Text>
                  </View>
                  <GlassToggle
                    value={autoUpd}
                    onValueChange={v => {
                      setAutoUpd(v);
                      settingsStorage.setAutoUpdateProviders(v);
                    }}
                  />
                </View>
              </>
            ) : null}

            {matches('Haptic feedback') ? (
              <>
                <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                  <View style={iconBoxStyle}>
                    <Smartphone size={18} color={theme.text} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Haptic feedback</Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>Subtle vibration for actions</Text>
                  </View>
                  <GlassToggle
                    value={haptic}
                    onValueChange={v => {
                      setHaptic(v);
                      settingsStorage.setHapticEnabled(v);
                    }}
                  />
                </View>
              </>
            ) : null}

            {matches('Auto-play next episode') ? (
              <>
                <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                  <View style={iconBoxStyle}>
                    <Play size={18} color={theme.text} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Auto-play next episode</Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>Continue automatically when episode ends</Text>
                  </View>
                  <GlassToggle
                    value={autoNext}
                    onValueChange={v => {
                      setAutoNext(v);
                      settingsStorage.setAutoNextEnabled(v);
                    }}
                  />
                </View>
              </>
            ) : null}

            {matches('Hold to preview') ? (
              <>
                <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                  <View style={iconBoxStyle}>
                    <Play size={18} color={theme.text} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Hold to preview</Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>Hold a title to preview details</Text>
                  </View>
                  <GlassToggle
                    value={holdPrev}
                    onValueChange={v => {
                      setHoldPrev(v);
                      settingsStorage.setHoldPreviewEnabled(v);
                    }}
                  />
                </View>
              </>
            ) : null}

            {matches('Clear metadata cache') ? (
              <>
                <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                <AnimatedPressable
                  scaleTo={0.98}
                  onPress={() => {
                    cacheStorage.clearAll();
                    showToast('Metadata cache cleared');
                  }}
                  style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                  <View style={iconBoxStyle}>
                    <Database size={18} color={theme.text} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Clear metadata cache</Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>Free up cached catalog & poster memory</Text>
                  </View>
                  <ChevronRight size={18} color={theme.muted} />
                </AnimatedPressable>
              </>
            ) : null}
          </GlassSurface>
        </Animated.View>
      </ScrollView>
    </AmbientCanvas>
  );
};
