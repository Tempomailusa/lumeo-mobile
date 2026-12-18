import React, {useState} from 'react';
import {Pressable, ScrollView, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {ArrowLeft, Folder, Minus, Plus, RefreshCw, Sparkles, Wifi} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {GlassToggle} from '../../design-system/components/GlassToggle';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useT} from '../../engine/i18n/i18nStore';
import {settingsStorage} from '../../engine/storage/settingsStore';

export const DownloadSettingsScreen: React.FC<{onBack: () => void}> = ({onBack}) => {
  const theme = useLumeoTheme();
  const {t} = useT();
  const insets = useSafeAreaInsets();

  const [folder, setFolder] = useState(() => settingsStorage.getDownloadFolderUri());
  const [conc, setConc] = useState(() => settingsStorage.getConcurrentDownloads());
  const [conns, setConns] = useState(() => settingsStorage.getDownloadConnections());
  const [wifiOnly, setWifiOnly] = useState(() => settingsStorage.isWifiOnlyDownloads());
  const [autoClean, setAutoClean] = useState(() =>
    settingsStorage.isAutoCleanWatchedDownloads(),
  );
  const [saveToGallery, setSaveToGallery] = useState(() =>
    settingsStorage.isSaveToGalleryEnabled(),
  );

  const pickFolder = async () => {
    try {
      const saf = (FileSystem as any).StorageAccessFramework;
      if (saf?.requestDirectoryPermissionsAsync) {
        const perm = await saf.requestDirectoryPermissionsAsync();
        if (perm?.granted && perm?.directoryUri) {
          settingsStorage.setDownloadFolderUri(perm.directoryUri);
          setFolder(perm.directoryUri);
          showToast('Download folder updated');
          return;
        }
      }
      const fallbackPublic = `${RNFS.DownloadDirectoryPath || RNFS.ExternalDirectoryPath}/LumeoDownloads`;
      await RNFS.mkdir(fallbackPublic).catch(() => {});
      settingsStorage.setDownloadFolderUri(fallbackPublic);
      setFolder(fallbackPublic);
      showToast('Download folder set to Downloads/LumeoDownloads');
    } catch {
      showToast('Using default app storage folder');
    }
  };

  return (
    <AmbientCanvas>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 18,
          paddingBottom: 90,
        }}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18}}>
          <Pressable
            onPress={onBack}
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: theme.glass,
              borderWidth: 1,
              borderColor: theme.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <ArrowLeft size={20} color={theme.text} />
          </Pressable>
          <Text style={{color: theme.text, fontSize: 30, fontWeight: '800'}}>{t('downloadsTitle')}</Text>
        </View>

        <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 8}}>
          {t('locationLabel')}
        </Text>
        <GlassSurface radius={24} style={{overflow: 'hidden'}}>
          <Pressable
            onPress={() => void pickFolder()}
            style={{flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Folder size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('downloadLocation')}</Text>
              <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12.5}}>
                {folder || 'Internal storage/Android/data/com.omedvasi.lumeo/LumeoDownloads'}
              </Text>
            </View>
          </Pressable>
          <View style={{height: 1, backgroundColor: theme.border, marginLeft: 68}} />
          <Pressable
            onPress={() => {
              settingsStorage.setDownloadFolderUri('');
              setFolder('');
              showToast(t('resetDefaultFolder'));
            }}
            style={{flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <RefreshCw size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('downloadLocation')}</Text>
              <Text style={{color: theme.muted, fontSize: 12.5}}>{t('resetDefaultFolder')}</Text>
            </View>
          </Pressable>
          <View style={{height: 1, backgroundColor: theme.border, marginLeft: 68}} />
          <View style={{flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Folder size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Save to Phone Gallery</Text>
              <Text style={{color: theme.muted, fontSize: 12.5}}>Automatically export downloaded movies to Movies/Lumeo with clean titles</Text>
            </View>
            <GlassToggle
              value={saveToGallery}
              onValueChange={v => {
                setSaveToGallery(v);
                settingsStorage.setSaveToGalleryEnabled(v);
              }}
            />
          </View>
        </GlassSurface>

        <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 22, marginBottom: 8}}>
          {t('queueSpeed')}
        </Text>
        <GlassSurface radius={24} style={{padding: 16, gap: 18}}>
          <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
            <View style={{flex: 1, paddingRight: 12}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('concurrentDownloads')}</Text>
              <Text style={{color: theme.muted, fontSize: 12.5}}>{t('yourDownloadsQueue')}</Text>
            </View>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
              <Pressable
                onPress={() => {
                  const v = Math.max(1, conc - 1);
                  setConc(v);
                  settingsStorage.setConcurrentDownloads(v);
                }}
                style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                <Minus size={15} color={theme.text} />
              </Pressable>
              <Text style={{color: theme.text, fontSize: 22, fontWeight: '800', minWidth: 22, textAlign: 'center'}}>{conc}</Text>
              <Pressable
                onPress={() => {
                  const v = Math.min(5, conc + 1);
                  setConc(v);
                  settingsStorage.setConcurrentDownloads(v);
                }}
                style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                <Plus size={15} color={theme.text} />
              </Pressable>
            </View>
          </View>

          <View style={{height: 1, backgroundColor: theme.border}} />

          <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
            <View style={{flex: 1, paddingRight: 12}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Parallel connections</Text>
              <Text style={{color: theme.muted, fontSize: 12.5}}>
                Split files across up to 16 threads for faster downloads
              </Text>
            </View>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
              <Pressable
                onPress={() => {
                  const v = Math.max(1, conns - 1);
                  setConns(v);
                  settingsStorage.setDownloadConnections(v);
                }}
                style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                <Minus size={15} color={theme.text} />
              </Pressable>
              <Text style={{color: theme.text, fontSize: 22, fontWeight: '800', minWidth: 26, textAlign: 'center'}}>{conns}</Text>
              <Pressable
                onPress={() => {
                  const v = Math.min(16, conns + 1);
                  setConns(v);
                  settingsStorage.setDownloadConnections(v);
                }}
                style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                <Plus size={15} color={theme.text} />
              </Pressable>
            </View>
          </View>
        </GlassSurface>

        <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 22, marginBottom: 8}}>
          {t('queueSpeed')}
        </Text>
        <GlassSurface radius={24} style={{overflow: 'hidden'}}>
          <View style={{flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Wifi size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('wifiOnlyDownloads')}</Text>
              <Text style={{color: theme.muted, fontSize: 12.5}}>{t('wifiOnlySub')}</Text>
            </View>
            <GlassToggle
              value={wifiOnly}
              onValueChange={v => {
                setWifiOnly(v);
                settingsStorage.setWifiOnlyDownloads(v);
              }}
            />
          </View>
          <View style={{height: 1, backgroundColor: theme.border, marginLeft: 68}} />
          <View style={{flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Sparkles size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('autoCleanWatched')}</Text>
              <Text style={{color: theme.muted, fontSize: 12.5}}>{t('autoCleanWatchedSub')}</Text>
            </View>
            <GlassToggle
              value={autoClean}
              onValueChange={v => {
                setAutoClean(v);
                settingsStorage.setAutoCleanWatchedDownloads(v);
              }}
            />
          </View>
        </GlassSurface>
      </ScrollView>
    </AmbientCanvas>
  );
};
