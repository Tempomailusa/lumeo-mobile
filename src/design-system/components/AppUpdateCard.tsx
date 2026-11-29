import React from 'react';
import {ActivityIndicator, Text, View} from 'react-native';
import {Download, ExternalLink, RefreshCw, ShieldAlert, Sparkles, X} from 'lucide-react-native';
import {useLumeoTheme} from '../ThemeProvider';
import {AnimatedPressable} from './AnimatedPressable';
import {GlassSurface} from './GlassSurface';
import {useAppUpdateStore} from '../../engine/updater/appUpdater';

function formatMb(bytes: number): string {
  return (Math.max(0, bytes) / (1024 * 1024)).toFixed(1);
}

export const AppUpdateCard: React.FC = () => {
  const theme = useLumeoTheme();
  const {
    currentVersion,
    isPlayStore,
    updateInfo,
    dismissedTag,
    status,
    progress,
    downloadedBytes,
    totalBytes,
    errorMessage,
    startUpdateFlow,
    dismissUpdate,
    cancelDownload,
  } = useAppUpdateStore();

  if (!updateInfo) return null;
  if (dismissedTag === updateInfo.tagName && status === 'idle') return null;

  const isDownloading = status === 'downloading';
  const isReady = status === 'ready_to_install';
  const needsPermission = status === 'needs_permission';
  const hasError = status === 'error';

  const actionLabel = isPlayStore
    ? 'Update on Google Play'
    : isReady
      ? 'Install Update'
      : needsPermission
        ? 'Allow Install Permission'
        : hasError
          ? 'Retry Download'
          : 'Download & Install';

  return (
    <GlassSurface
      radius={24}
      style={{
        marginTop: 18,
        padding: 16,
        borderWidth: 1,
        borderColor: `${theme.amberEnd}66`,
      }}>
      <View style={{flexDirection: 'row', alignItems: 'flex-start', gap: 12}}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 15,
            backgroundColor: theme.accentSoft,
            borderWidth: 1,
            borderColor: `${theme.amberEnd}55`,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          {needsPermission ? (
            <ShieldAlert size={20} color={theme.amberEnd} />
          ) : (
            <Sparkles size={20} color={theme.amberEnd} />
          )}
        </View>

        <View style={{flex: 1}}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap'}}>
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 999,
                backgroundColor: theme.accentSoft,
              }}>
              <Text style={{color: theme.amberEnd, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4}}>
                UPDATE AVAILABLE · v{updateInfo.version}
              </Text>
            </View>
            <Text style={{color: theme.muted, fontSize: 11.5, fontWeight: '600'}}>
              Current: v{currentVersion}
            </Text>
          </View>

          <Text
            numberOfLines={1}
            style={{
              color: theme.text,
              fontSize: 16,
              fontWeight: '800',
              letterSpacing: -0.2,
              marginTop: 6,
            }}>
            {updateInfo.title || `Lumeo v${updateInfo.version}`}
          </Text>

          <Text
            numberOfLines={2}
            style={{
              color: theme.muted,
              fontSize: 12.5,
              lineHeight: 17.5,
              marginTop: 3,
            }}>
            {needsPermission
              ? 'Enable "Allow from this source" in Android Settings, then return to Lumeo to complete installation.'
              : hasError
                ? errorMessage || 'Could not download update package.'
                : updateInfo.notes}
          </Text>
        </View>

        {!isDownloading ? (
          <AnimatedPressable
            onPress={dismissUpdate}
            scaleTo={0.9}
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: theme.glassStrong,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <X size={15} color={theme.muted} />
          </AnimatedPressable>
        ) : null}
      </View>

      {isDownloading ? (
        <View style={{marginTop: 14}}>
          <View style={{flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6}}>
            <Text style={{color: theme.text, fontSize: 12, fontWeight: '700'}}>
              Downloading package ({Math.round(progress)}%)
            </Text>
            <Text style={{color: theme.muted, fontSize: 12, fontWeight: '600'}}>
              {formatMb(downloadedBytes)}
              {totalBytes > 0 ? ` / ${formatMb(totalBytes)} MB` : ' MB'}
            </Text>
          </View>
          <View
            style={{
              height: 7,
              borderRadius: 999,
              backgroundColor: theme.glassStrong,
              overflow: 'hidden',
            }}>
            <View
              style={{
                width: `${Math.min(100, Math.max(4, progress))}%`,
                height: '100%',
                borderRadius: 999,
                backgroundColor: theme.amberEnd,
              }}
            />
          </View>
          <View style={{flexDirection: 'row', justifyContent: 'flex-end', marginTop: 10}}>
            <AnimatedPressable
              onPress={cancelDownload}
              scaleTo={0.95}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 999,
                backgroundColor: theme.glassStrong,
              }}>
              <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '700'}}>Cancel</Text>
            </AnimatedPressable>
          </View>
        </View>
      ) : (
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14}}>
          <AnimatedPressable
            onPress={() => void startUpdateFlow()}
            scaleTo={0.97}
            style={{
              flex: 1,
              height: 42,
              borderRadius: 999,
              backgroundColor: theme.amberEnd,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}>
            {status === 'checking' ? (
              <ActivityIndicator size="small" color="#0B0C10" />
            ) : isPlayStore ? (
              <ExternalLink size={16} color="#0B0C10" />
            ) : hasError ? (
              <RefreshCw size={16} color="#0B0C10" />
            ) : (
              <Download size={16} color="#0B0C10" />
            )}
            <Text style={{color: '#0B0C10', fontSize: 13.5, fontWeight: '800'}}>
              {actionLabel}
            </Text>
          </AnimatedPressable>

          <AnimatedPressable
            onPress={dismissUpdate}
            scaleTo={0.96}
            style={{
              height: 42,
              paddingHorizontal: 16,
              borderRadius: 999,
              backgroundColor: theme.glassStrong,
              borderWidth: 1,
              borderColor: theme.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Text style={{color: theme.text, fontSize: 13, fontWeight: '700'}}>Later</Text>
          </AnimatedPressable>
        </View>
      )}
    </GlassSurface>
  );
};
