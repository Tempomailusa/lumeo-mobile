import React, {useState} from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  Text,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import WebView from 'react-native-webview';
import {ExternalLink, Film, X} from 'lucide-react-native';
import {create} from 'zustand';
import {useLumeoTheme} from '../ThemeProvider';
import {GlassSurface} from './GlassSurface';

interface TrailerRequest {
  title: string;
  youtubeId?: string;
  url?: string;
}

interface TrailerModalState {
  active: TrailerRequest | null;
  open: (req: TrailerRequest) => void;
  close: () => void;
}

const useTrailerModalStore = create<TrailerModalState>(set => ({
  active: null,
  open: req => set({active: req}),
  close: () => set({active: null}),
}));

export const openInAppTrailer = (req: TrailerRequest) => {
  useTrailerModalStore.getState().open(req);
};

export const TrailerPlayerModal: React.FC = () => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const active = useTrailerModalStore(s => s.active);
  const close = useTrailerModalStore(s => s.close);
  const [loading, setLoading] = useState(true);

  if (!active) return null;

  const cleanTitle = active.title.replace(/\(\d{4}\)/g, '').trim();
  const externalUrl = active.youtubeId
    ? `https://www.youtube.com/watch?v=${encodeURIComponent(active.youtubeId)}`
    : active.url ||
      `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanTitle + ' official trailer')}`;

  const directVideoUrl =
    active.url && /\.(mp4|m3u8|webm)(\?|$)/i.test(active.url) ? active.url : '';

  const embedUrl = active.youtubeId
    ? `https://www.youtube.com/embed/${encodeURIComponent(active.youtubeId)}?autoplay=1&playsinline=1&rel=0&modestbranding=1&origin=${encodeURIComponent('https://lumeo.app')}`
    : !directVideoUrl && active.url
      ? active.url
      : `https://m.youtube.com/results?search_query=${encodeURIComponent(cleanTitle + ' official trailer')}`;

  const html = directVideoUrl
    ? `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
    <style>
      html, body { width: 100%; height: 100%; margin: 0; padding: 0; background: #000; display: flex; align-items: center; justify-content: center; overflow: hidden; }
      video { width: 100%; height: 100%; object-fit: contain; }
    </style>
  </head>
  <body>
    <video src="${directVideoUrl}" controls autoplay playsinline></video>
  </body>
</html>`
    : active.youtubeId
      ? `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
    <style>
      html, body, iframe { width: 100%; height: 100%; margin: 0; padding: 0; border: 0; overflow: hidden; background: #000; }
    </style>
  </head>
  <body>
    <iframe
      src="${embedUrl}"
      title="${cleanTitle.replace(/"/g, '')} Trailer"
      allow="autoplay; accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      referrerpolicy="strict-origin-when-cross-origin"
      allowfullscreen>
    </iframe>
  </body>
</html>`
      : '';

  const source = html ? {html, baseUrl: 'https://lumeo.app'} : {uri: embedUrl};

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        setLoading(true);
        close();
      }}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(6, 7, 10, 0.94)',
          justifyContent: 'center',
          paddingHorizontal: 14,
          paddingTop: insets.top + 12,
          paddingBottom: Math.max(18, insets.bottom + 12),
        }}>
        <GlassSurface
          strong
          radius={26}
          style={{
            backgroundColor: theme.sheet,
            borderWidth: 1,
            borderColor: theme.topHighlight,
            overflow: 'hidden',
          }}>
          {/* Header */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: theme.border,
              gap: 10,
            }}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1}}>
              <Film size={18} color={theme.amberEnd} />
              <Text
                numberOfLines={1}
                style={{color: theme.text, fontSize: 15.5, fontWeight: '800', flex: 1}}>
                {active.title} · Trailer
              </Text>
            </View>

            <Pressable
              onPress={() => void Linking.openURL(externalUrl)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 14,
                backgroundColor: theme.glassStrong,
                borderWidth: 1,
                borderColor: theme.border,
              }}>
              <ExternalLink size={13} color={theme.muted} />
              <Text style={{color: theme.muted, fontSize: 11.5, fontWeight: '700'}}>
                YouTube
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setLoading(true);
                close();
              }}
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: theme.glassStrong,
                borderWidth: 1,
                borderColor: theme.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <X size={17} color={theme.text} />
            </Pressable>
          </View>

          {/* In-App Video Frame */}
          <View
            style={{
              width: '100%',
              aspectRatio: active.youtubeId || directVideoUrl ? 16 / 9 : 16 / 14,
              backgroundColor: '#000',
              position: 'relative',
            }}>
            <WebView
              source={source}
              style={{flex: 1, backgroundColor: '#000'}}
              javaScriptEnabled
              domStorageEnabled
              allowsFullscreenVideo
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              mixedContentMode="compatibility"
              originWhitelist={['*']}
              onLoadStart={() => setLoading(true)}
              onLoadEnd={() => setLoading(false)}
            />
            {loading ? (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: 0,
                  bottom: 0,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(0,0,0,0.45)',
                }}>
                <ActivityIndicator size="large" color={theme.amberEnd} />
              </View>
            ) : null}
          </View>
        </GlassSurface>
      </View>
    </Modal>
  );
};
