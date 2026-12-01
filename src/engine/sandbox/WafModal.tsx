import React, {useRef, useState} from 'react';
import {Modal, Pressable, Text, View} from 'react-native';
import WebView from 'react-native-webview';
import {SafeAreaView} from 'react-native-safe-area-context';
import {X} from 'lucide-react-native';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {getCookieHeader, getCookieMap} from '../network/cookieManager';
import {commonHeaders} from '../providers/headers';
import {useWafStore} from './wafResolver';

export const WafModal: React.FC = () => {
  const req = useWafStore(s => s.current);
  const finishCurrent = useWafStore(s => s.finishCurrent);
  const theme = useLumeoTheme();
  const webRef = useRef<WebView>(null);
  const [title, setTitle] = useState('Verify Security Check');
  const settledRef = useRef(false);

  if (!req) return null;

  const closeWithError = (msg: string) => {
    if (settledRef.current) return;
    settledRef.current = true;
    req.reject(new Error(msg));
    settledRef.current = false;
    finishCurrent();
  };

  const headerUa = Object.entries(req.options?.headers || {}).find(
    ([k]) => k.toLowerCase() === 'user-agent',
  )?.[1];
  const resolvedUa = headerUa || commonHeaders['User-Agent'];

  const resolveFromWebView = async (url: string, html: string) => {
    if (settledRef.current) return;
    settledRef.current = true;
    try {
      const cookies = await getCookieHeader(url);
      const cookieMap = await getCookieMap(url);
      req.resolve({
        data: html,
        cookies,
        cookieMap,
        userAgent: resolvedUa,
        url,
      });
    } finally {
      settledRef.current = false;
      finishCurrent();
    }
  };

  const captureScript = `
    (function() {
      try {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          __wafCapture: true,
          url: window.location.href,
          html: document.documentElement.outerHTML
        }));
      } catch (e) {}
    })(); true;
  `;

  return (
    <Modal
      visible
      animationType="slide"
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}>
      <SafeAreaView style={{flex: 1, backgroundColor: theme.bg}}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 16,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderColor: theme.border,
          }}>
          <View style={{flex: 1, paddingRight: 12}}>
            <Text numberOfLines={1} style={{color: theme.text, fontSize: 16, fontWeight: '700'}}>
              {req.options?.title || title}
            </Text>
            <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12}}>
              {req.options?.description || 'Complete verification, then tap Done'}
            </Text>
          </View>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
            <Pressable
              onPress={() => webRef.current?.injectJavaScript(captureScript)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 16,
                backgroundColor: theme.amberEnd,
              }}>
              <Text style={{color: theme.amberInk, fontWeight: '800', fontSize: 13}}>
                Done
              </Text>
            </Pressable>
            <Pressable
              onPress={() => closeWithError('Verification cancelled by user')}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: theme.glass,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <X size={18} color={theme.text} />
            </Pressable>
          </View>
        </View>

        <WebView
          ref={webRef}
          source={{uri: req.url, headers: req.options?.headers}}
          userAgent={resolvedUa}
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          javaScriptEnabled
          onNavigationStateChange={nav => {
            if (nav.title) setTitle(nav.title);
          }}
          onMessage={event => {
            try {
              const parsed = JSON.parse(event.nativeEvent.data);
              if (parsed?.__wafCapture) {
                void resolveFromWebView(parsed.url || req.url, parsed.html || '');
              }
            } catch {}
          }}
        />
      </SafeAreaView>
    </Modal>
  );
};
