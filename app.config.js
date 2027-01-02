const fs = require('fs');
const path = require('path');

const tmdbApiKey =
  process.env.TMDB_API_KEY || process.env.EXPO_PUBLIC_TMDB_API_KEY || '';
const admobAndroidAppId =
  process.env.ADMOB_ANDROID_APP_ID || 'ca-app-pub-8041889196861713~4505408407';

module.exports = () => {
  const IS_PLAYSTORE = process.env.APP_VARIANT === 'playstore';
  const IS_TV = process.env.EXPO_TV === '1' || process.env.APP_VARIANT === 'tv';
  const PACKAGE_NAME = 'com.omedvasi.lumeo';
  const APP_SCHEME = 'lumeo';

  const plugins = [
    './plugins/with-lumeo-native-modules.js',
    './plugins/with-android-config.js',
    './plugins/with-saf-storage.js',
    './plugins/with-uri-permissions.js',
    './plugins/with-proguard.js',
    './plugins/with-jvm-args.js',
    './plugins/with-notifee-service.js',
    './plugins/with-release-gradle.js',
    './plugins/with-android-signing.js',
    './plugins/with-okhttp-client.js',
    './plugins/with-app-updater.js',
    [
      'expo-camera',
      {
        cameraPermission: 'Allow Lumeo to scan cast receiver QR codes.',
        recordAudioAndroid: false,
      },
    ],
    [
      'expo-local-authentication',
      {
        faceIDPermission: 'Allow Lumeo to unlock protected profiles and providers.',
      },
    ],
    [
      'react-native-video',
      {
        enableNotificationControls: true,
        enableAndroidPictureInPicture: true,
        androidExtensions: {
          useExoplayerRtsp: false,
          useExoplayerSmoothStreaming: true,
          useExoplayerHls: true,
          useExoplayerDash: true,
        },
      },
    ],
    [
      'react-native-google-cast',
      {
        androidPlayServicesCastFrameworkVersion: '22.3.1',
        expandedController: true,
      },
    ],
    [
      'react-native-google-mobile-ads',
      {
        androidAppId: admobAndroidAppId,
        iosAppId: process.env.ADMOB_IOS_APP_ID || 'ca-app-pub-3940256099942544~1458002511',
      },
    ],
    'react-native-edge-to-edge',
    [
      'react-native-bootsplash',
      {
        assetsDir: 'assets/bootsplash',
        android: {
          parentTheme: 'EdgeToEdge',
        },
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 28,
          usePrecompiledHeaders: true,
          useLegacyPackaging: true,
          extraMavenRepos: [
            '../../node_modules/@notifee/react-native/android/libs',
          ],
          enableProguardInReleaseBuilds: true,
          splits: {
            abi: {
              enable: true,
              reset: false,
              include: ['armeabi-v7a', 'arm64-v8a'],
              universalApk: true,
            },
          },
          buildVariants: {
            release: {
              minifyEnabled: true,
              shrinkResources: true,
              splits: {
                abi: {
                  enable: true,
                  reset: false,
                  include: ['armeabi-v7a', 'arm64-v8a'],
                },
              },
            },
            debug: {minifyEnabled: false, debuggable: true},
          },
        },
        ios: {},
      },
    ],
    [
      'expo-dev-client',
      {
        launchMode: 'most-recent',
      },
    ],
    'expo-font',
    'expo-image',
    'expo-status-bar',
    ...(IS_TV
      ? [
          [
            '@react-native-tvos/config-tv',
            {
              isTV: true,
              androidTVBanner: './assets/tv-banner.png',
            },
          ],
        ]
      : []),
  ];

  return {
    expo: {
      name: 'Lumeo',
      scheme: [APP_SCHEME, 'lumeo-cast'],
      displayName: 'Lumeo',
      jsEngine: 'hermes',
      newArchEnabled: true,
      autolinking: {exclude: ['expo-splash-screen']},
      plugins,
      slug: 'lumeo',
      version: '1.0.25',
      userInterfaceStyle: 'automatic',
      experiments: {
        reactCompiler: true,
      },
      android: {
        package: PACKAGE_NAME,
        versionCode: 126,
        permissions: [
          'FOREGROUND_SERVICE',
          'FOREGROUND_SERVICE_DATA_SYNC',
          'FOREGROUND_SERVICE_MEDIA_PLAYBACK',
          'ACCESS_NETWORK_STATE',
          'ACCESS_WIFI_STATE',
          'CHANGE_WIFI_MULTICAST_STATE',
          'INTERNET',
          'WRITE_SETTINGS',
          'WAKE_LOCK',
          'POST_NOTIFICATIONS',
          'USE_BIOMETRIC',
          'USE_FINGERPRINT',
          'com.android.vending.BILLING',
          'com.google.android.gms.permission.AD_ID',
          ...(!IS_PLAYSTORE
            ? [
                'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
                'REQUEST_INSTALL_PACKAGES',
                'READ_MEDIA_VIDEO',
                'WRITE_EXTERNAL_STORAGE',
              ]
            : []),
        ],
        blockedPermissions: [
          'android.permission.RECORD_AUDIO',
          'android.permission.MANAGE_EXTERNAL_STORAGE',
          ...(IS_PLAYSTORE
            ? [
                'android.permission.READ_EXTERNAL_STORAGE',
                'android.permission.READ_MEDIA_VIDEO',
                'android.permission.WRITE_EXTERNAL_STORAGE',
                'android.permission.REQUEST_INSTALL_PACKAGES',
              ]
            : []),
        ],
        queries: [
          {action: 'VIEW', data: {scheme: 'http'}},
          {action: 'VIEW', data: {scheme: 'https'}},
          {action: 'VIEW', data: {scheme: 'vlc'}},
          {action: 'VIEW', data: {scheme: 'upi'}},
        ],
        allowBackup: true,
        adaptiveIcon: {
          foregroundImage: './assets/adaptive_icon.png',
          backgroundColor: '#0B0C10',
        },
        launchMode: 'singleTask',
        supportsPictureInPicture: true,
      },
      ios: {},
      platforms: ['ios', 'android'],
      extra: {
        isPlayStore: IS_PLAYSTORE,
        isTV: IS_TV,
        tmdbApiKey,
        defaultNoticeUrl:
          'https://cdn.jsdelivr.net/gh/Tempomailusa/lumeo-mobile@main/notice.json',
        castServiceUrl:
          process.env.LUMEO_CAST_SERVICE_URL ||
          'https://cast.lumeo-app.workers.dev/v1',
        castIceServers: JSON.parse(process.env.LUMEO_CAST_ICE_SERVERS || '[]'),
      },
    },
  };
};
