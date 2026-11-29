const fs = require('fs');
const path = require('path');
const {
  withAppBuildGradle,
  withAndroidManifest,
  withDangerousMod,
} = require('expo/config-plugins');

const FILE_PATHS_XML = `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
  <cache-path name="apk_cache" path="." />
  <files-path name="apk_files" path="." />
  <external-files-path name="apk_external" path="." />
</paths>
`;

const LUMEO_NOTIF_ICON_XML = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="100"
    android:viewportHeight="100">
  <path
      android:fillColor="#FFFFFF"
      android:pathData="M50,6 C55,36 64,45 94,50 C64,55 55,64 50,94 C45,64 36,55 6,50 C36,45 45,36 50,6 Z" />
</vector>
`;

/**
 * Configures:
 * 1. BuildConfig.IS_PLAYSTORE
 * 2. Monochrome ic_lumeo_notif vector icon + DownloadForegroundService (dataSync)
 * 3. Direct GitHub APK FileProvider + XML paths when !isPlayStore
 */
module.exports = function withAppUpdater(config) {
  const isPlayStore = Boolean(config.extra?.isPlayStore);

  config = withAppBuildGradle(config, cfg => {
    let contents = cfg.modResults.contents;
    const fieldLine = `        buildConfigField "boolean", "IS_PLAYSTORE", "${isPlayStore}"`;
    if (contents.includes('buildConfigField "boolean", "IS_PLAYSTORE"')) {
      contents = contents.replace(
        /\s*buildConfigField "boolean", "IS_PLAYSTORE", "(true|false)"/,
        `\n${fieldLine}`,
      );
    } else if (contents.includes('REACT_NATIVE_RELEASE_LEVEL')) {
      contents = contents.replace(
        /(buildConfigField "String", "REACT_NATIVE_RELEASE_LEVEL"[^\n]*\n)/,
        `$1${fieldLine}\n`,
      );
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async cfg => {
      const resDir = path.join(
        cfg.modRequest.projectRoot,
        'android',
        'app',
        'src',
        'main',
        'res',
      );
      const drawableDir = path.join(resDir, 'drawable');
      fs.mkdirSync(drawableDir, {recursive: true});
      fs.writeFileSync(
        path.join(drawableDir, 'ic_lumeo_notif.xml'),
        LUMEO_NOTIF_ICON_XML,
        'utf8',
      );

      const xmlDir = path.join(resDir, 'xml');
      const xmlFile = path.join(xmlDir, 'lumeo_file_paths.xml');
      if (isPlayStore) {
        if (fs.existsSync(xmlFile)) fs.unlinkSync(xmlFile);
      } else {
        fs.mkdirSync(xmlDir, {recursive: true});
        fs.writeFileSync(xmlFile, FILE_PATHS_XML, 'utf8');
      }
      return cfg;
    },
  ]);

  config = withAndroidManifest(config, cfg => {
    const app = cfg.modResults.manifest.application?.[0];
    if (!app) return cfg;

    // Ensure native DownloadForegroundService (dataSync) is registered
    if (!app.service) app.service = [];
    const dlSvc = '.DownloadForegroundService';
    const hasDlSvc = app.service.some(
      s => s.$ && (s.$['android:name'] === dlSvc || s.$['android:name'] === 'com.omedvasi.lumeo.DownloadForegroundService'),
    );
    if (!hasDlSvc) {
      app.service.push({
        $: {
          'android:name': dlSvc,
          'android:exported': 'false',
          'android:foregroundServiceType': 'dataSync',
        },
      });
    }

    if (!app.provider) app.provider = [];
    const authority = '${applicationId}.fileprovider';
    app.provider = app.provider.filter(
      p => p.$?.['android:authorities'] !== authority,
    );

    if (!isPlayStore) {
      app.provider.push({
        $: {
          'android:name': 'androidx.core.content.FileProvider',
          'android:authorities': authority,
          'android:exported': 'false',
          'android:grantUriPermissions': 'true',
        },
        'meta-data': [
          {
            $: {
              'android:name': 'android.support.FILE_PROVIDER_PATHS',
              'android:resource': '@xml/lumeo_file_paths',
            },
          },
        ],
      });
    }
    return cfg;
  });

  return config;
};
