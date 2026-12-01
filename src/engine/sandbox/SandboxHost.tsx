import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {View} from 'react-native';
import WebView from 'react-native-webview';
import {SANDBOX_RUNTIME} from './generated/sandboxRuntime.generated';
import {sandboxBridge} from './sandboxBridge';
import {buildSandboxHtml, SANDBOX_ORIGIN} from './sandboxHtml';

export const SandboxHost: React.FC = () => {
  const webViewRef = useRef<WebView>(null);
  const [instanceKey, setInstanceKey] = useState(0);
  const html = useMemo(() => buildSandboxHtml(SANDBOX_RUNTIME), []);

  const inject = useCallback((script: string) => {
    webViewRef.current?.injectJavaScript(script);
  }, []);

  const requestReload = useCallback(() => {
    sandboxBridge.handleReload();
    setInstanceKey(k => k + 1);
  }, []);

  useEffect(() => {
    sandboxBridge.register(inject, requestReload);
    return () => sandboxBridge.unregister();
  }, [inject, requestReload]);

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: 1,
        height: 1,
        opacity: 0,
        left: -100,
        top: -100,
      }}>
      <WebView
        key={instanceKey}
        ref={webViewRef}
        source={{html, baseUrl: SANDBOX_ORIGIN}}
        originWhitelist={[SANDBOX_ORIGIN]}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess={false}
        allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never"
        onMessage={e => sandboxBridge.handleMessage(e.nativeEvent.data)}
        onShouldStartLoadWithRequest={req => req.url === SANDBOX_ORIGIN}
        onRenderProcessGone={requestReload}
        onContentProcessDidTerminate={requestReload}
      />
    </View>
  );
};
