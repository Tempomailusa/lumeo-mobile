import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, BackHandler, Modal, Pressable, Text, View} from 'react-native';
import WebView from 'react-native-webview';
import {SafeAreaView} from 'react-native-safe-area-context';
import {X} from 'lucide-react-native';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {
  clearSiteCookies,
  getCookieHeader,
  getCookieMap,
  getCookieObjects,
  setCookieString,
} from '../network/cookieManager';
import {commonHeaders} from '../providers/headers';
import {getJarCookieHeader, storeJarCookies} from './providerCookieJar';
import {useWafStore} from './wafResolver';

const CAPTURE_HTML_JS = `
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

export const WafModal: React.FC = () => {
  const req = useWafStore(s => s.current);
  const finishCurrent = useWafStore(s => s.finishCurrent);
  const theme = useLumeoTheme();
  const webRef = useRef<WebView>(null);
  const [title, setTitle] = useState('Verify Security Check');
  const [prepared, setPrepared] = useState(false);
  const settledRef = useRef(false);
  const preparedRef = useRef(false);
  const initialCookiesRef = useRef<Record<string, string>>({});
  const currentUrlRef = useRef<string>('');
  const pendingResolveRef = useRef(false);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const headerUa = Object.entries(req?.options?.headers || {}).find(
    ([k]) => k.toLowerCase() === 'user-agent',
  )?.[1];
  const resolvedUa = headerUa || commonHeaders['User-Agent'];

  useEffect(() => {
    settledRef.current = false;
    preparedRef.current = false;
    pendingResolveRef.current = false;
    setPrepared(false);
    initialCookiesRef.current = {};
    currentUrlRef.current = req?.url || '';
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }

    if (!req) return;
    let cancelled = false;
    (async () => {
      await clearSiteCookies(req.url).catch(() => {});
      const seed = getJarCookieHeader(req.author, req.url);
      if (seed) {
        await setCookieString(req.url, seed).catch(() => {});
      }
      const snapshot = await getCookieMap(req.url);
      if (!cancelled) {
        initialCookiesRef.current = snapshot;
        preparedRef.current = true;
        setPrepared(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [req]);

  const finishAndClean = useCallback(async (url: string) => {
    await clearSiteCookies(url).catch(() => {});
    finishCurrent();
  }, [finishCurrent]);

  const closeWithError = useCallback(
    async (msg: string) => {
      if (!req || settledRef.current) return;
      settledRef.current = true;
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
      req.reject(new Error(msg));
      await finishAndClean(req.url);
    },
    [req, finishAndClean],
  );

  const resolveFromWebView = useCallback(
    async (url: string, html: string) => {
      if (!req || settledRef.current) return;
      settledRef.current = true;
      pendingResolveRef.current = false;
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
      try {
        const targetUrl = url || currentUrlRef.current || req.url;
        const [cookieObjects, cookieMap, cookies] = await Promise.all([
          getCookieObjects(targetUrl),
          getCookieMap(targetUrl),
          getCookieHeader(targetUrl),
        ]);
        let host = '';
        try {
          host = new URL(targetUrl).hostname;
        } catch {}
        if (cookieObjects.length > 0) {
          storeJarCookies(
            req.author,
            targetUrl,
            cookieObjects.map(c => {
              const exp = c.expires ? Date.parse(c.expires) : NaN;
              return {
                name: c.name,
                value: c.value,
                domain: c.domain || host,
                expiresAt: Number.isNaN(exp) ? null : exp,
              };
            }),
          );
        }
        req.resolve({
          data: html,
          cookies,
          cookieMap,
          userAgent: resolvedUa,
          url: targetUrl,
        });
      } finally {
        await finishAndClean(req.url);
      }
    },
    [req, resolvedUa, finishAndClean],
  );

  const triggerCapture = useCallback(() => {
    if (!req || settledRef.current || pendingResolveRef.current) return;
    pendingResolveRef.current = true;
    webRef.current?.injectJavaScript(CAPTURE_HTML_JS);
    fallbackTimerRef.current = setTimeout(() => {
      if (pendingResolveRef.current && !settledRef.current) {
        void resolveFromWebView(currentUrlRef.current || req.url, '');
      }
    }, 1200);
  }, [req, resolveFromWebView]);

  // Auto-resolve when waitForCookie is issued/refreshed
  useEffect(() => {
    const cookieName = req?.options?.waitForCookie;
    const url = req?.url;
    if (!req || !cookieName || !url) return;
    let cancelled = false;
    const poll = async () => {
      if (cancelled || settledRef.current || !preparedRef.current) return;
      const map = await getCookieMap(url);
      const cur = map[cookieName];
      const init = initialCookiesRef.current[cookieName];
      if (cur && (!init || cur !== init)) {
        triggerCapture();
      }
    };
    const timer = setInterval(() => {
      void poll();
    }, 800);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [req, triggerCapture]);

  // Optional timeout guard + Android Back press
  useEffect(() => {
    if (!req) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      void closeWithError('Verification cancelled by user');
      return true;
    });
    const timeoutTimer = req.options?.timeoutMs
      ? setTimeout(() => {
          void closeWithError('Verification timed out');
        }, req.options.timeoutMs)
      : null;
    return () => {
      sub.remove();
      if (timeoutTimer) clearTimeout(timeoutTimer);
    };
  }, [req, closeWithError]);

  if (!req) return null;

  return (
    <Modal
      visible
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => void closeWithError('Verification cancelled by user')}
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
              onPress={triggerCapture}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 16,
                backgroundColor: theme.amberEnd,
              }}>
              <Text style={{color: theme.amberInk, fontWeight: '800', fontSize: 13}}>Done</Text>
            </Pressable>
            <Pressable
              onPress={() => void closeWithError('Verification cancelled by user')}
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

        {prepared ? (
          <WebView
            ref={webRef}
            source={{uri: req.url, headers: req.options?.headers}}
            userAgent={resolvedUa}
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            javaScriptEnabled
            injectedJavaScript={req.options?.injectedJavaScript}
            onNavigationStateChange={nav => {
              if (nav.title) setTitle(nav.title);
              if (nav.url) currentUrlRef.current = nav.url;
            }}
            onMessage={event => {
              try {
                const parsed = JSON.parse(event.nativeEvent.data);
                if (parsed?.__wafCapture) {
                  void resolveFromWebView(parsed.url || currentUrlRef.current || req.url, parsed.html || '');
                } else if (parsed?.__waf && (parsed.data !== undefined || parsed.token !== undefined)) {
                  const payload = parsed.data !== undefined ? parsed.data : parsed.token;
                  const html = typeof payload === 'string' ? payload : JSON.stringify(payload);
                  void resolveFromWebView(currentUrlRef.current || req.url, html);
                }
              } catch {}
            }}
          />
        ) : (
          <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
            <ActivityIndicator size="large" color={theme.amberEnd} />
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
};
