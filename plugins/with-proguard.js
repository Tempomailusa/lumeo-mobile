const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const RULES = `
# Add any project specific keep options here:
-keep class com.swmansion.reanimated.** { *; }
-keep class com.swmansion.gesturehandler.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }

# libtorrent4j (Required for JNI to find the classes and methods)
-keep class org.libtorrent4j.** { *; }
-keep interface org.libtorrent4j.** { *; }
-keep enum org.libtorrent4j.** { *; }

# Keep custom native modules (both com.omedvasi.lumeo and dynamic package)
-keep class com.omedvasi.lumeo.** { *; }

# Google Play Billing Library
-keep class com.android.billingclient.** { *; }

# Video player, Media3, FFmpeg decoder, Orientation, Volume, Brightness & Cast
-keep class com.brentvatne.** { *; }
-keep class androidx.media3.** { *; }
-keep class org.jellyfin.media3.** { *; }
-keep class org.wonday.orientation.** { *; }
-keep class com.reactnativevolumemanager.** { *; }
-keep class expo.modules.brightness.** { *; }
-keep class com.reactnative.googlecast.** { *; }
-keep class androidx.mediarouter.** { *; }

# WebRTC optional native codec bindings (suppress R8 missing class error)
-dontwarn org.webrtc.Dav1dDecoder$Natives
-dontwarn org.webrtc.**
-dontwarn org.jellyfin.media3.**
`;

module.exports = function withProguardRules(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const proguardRulesFile = path.join(
        cfg.modRequest.projectRoot,
        'android',
        'app',
        'proguard-rules.pro'
      );
      
      const packageName = cfg.android?.package || 'com.omedvasi.lumeo';

      if (fs.existsSync(proguardRulesFile)) {
        let content = fs.readFileSync(proguardRulesFile, 'utf8');
        if (!content.includes('org.libtorrent4j')) {
          content += RULES;
          // Add the current package name to proguard rules
          if (packageName !== 'com.omedvasi.lumeo') {
            content += `-keep class ${packageName}.** { *; }\n`;
          }
          fs.writeFileSync(proguardRulesFile, content, 'utf8');
        }
      }
      return cfg;
    },
  ]);
};
