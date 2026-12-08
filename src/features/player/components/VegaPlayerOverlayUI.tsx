import React from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  ListVideo,
  RefreshCw,
  RotateCcw,
  Server,
} from 'lucide-react-native';
import type {PlaybackErrorDetails} from '../../../engine/player/playbackErrorRetry';
import type {Stream} from '../../../engine/providers/types';

/**
 * Translucent Apple Liquid Glass surface tuned for video overlays:
 * multi-stop diagonal specular sheen + top edge highlight + crisp border at 60fps.
 */
export const PlayerGlassSurface: React.FC<{
  children?: React.ReactNode;
  radius: number;
  baseBg?: string;
  borderColor?: string;
  style?: StyleProp<ViewStyle>;
}> = ({
  children,
  radius,
  baseBg = 'rgba(20, 22, 28, 0.36)',
  borderColor = 'rgba(255, 255, 255, 0.32)',
  style,
}) => (
  <View
    style={[
      {
        borderRadius: radius,
        backgroundColor: baseBg,
        borderWidth: 1,
        borderColor,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: {width: 0, height: 6},
        shadowOpacity: 0.36,
        shadowRadius: 14,
      },
      style,
    ]}>
    <LinearGradient
      pointerEvents="none"
      colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0.14)']}
      locations={[0, 0.42, 1]}
      start={{x: 0.05, y: 0}}
      end={{x: 0.92, y: 1}}
      style={StyleSheet.absoluteFill}
    />
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: radius * 0.35,
        right: radius * 0.35,
        height: 1,
        backgroundColor: 'rgba(255,255,255,0.48)',
      }}
    />
    {children}
  </View>
);

export const PlayerSheetRow: React.FC<{
  title: string;
  subtitle?: string;
  selected?: boolean;
  failed?: boolean;
  onPress: () => void;
}> = ({title, subtitle, selected = false, failed = false, onPress}) => (
  <Pressable
    onPress={onPress}
    style={({pressed}) => [
      {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 11,
        borderRadius: 18,
        backgroundColor: selected ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.08)',
        borderWidth: 1,
        borderColor: selected ? 'rgba(255,255,255,0.75)' : 'transparent',
        gap: 10,
      },
      pressed && {transform: [{scale: 0.97}], backgroundColor: 'rgba(255,255,255,0.22)'},
    ]}>
    <View style={{flex: 1}}>
      <Text numberOfLines={1} style={{color: '#FFFFFF', fontSize: 14, fontWeight: '600'}}>
        {title}
      </Text>
      {subtitle ? (
        <Text
          numberOfLines={1}
          style={{
            color: failed ? '#F87171' : 'rgba(255,255,255,0.66)',
            fontSize: 11.5,
            marginTop: 1,
          }}>
          {subtitle}
        </Text>
      ) : null}
    </View>
    {selected ? (
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          backgroundColor: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Check size={13} strokeWidth={3} color="#111111" />
      </View>
    ) : null}
  </Pressable>
);

export interface BottomBarItem {
  id: string;
  label: string;
  active?: boolean;
  visible: boolean;
  onPress: () => void;
  Icon: React.ComponentType<{size: number; color: string}>;
}

export const VegaBottomControlBar: React.FC<{items: BottomBarItem[]; accentColor: string}> = ({
  items,
}) => {
  const visible = items.filter(i => i.visible);
  if (visible.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      bounces={false}
      contentContainerStyle={{
        flexGrow: 1,
        minWidth: '100%',
        alignItems: 'center',
        justifyContent: visible.length <= 1 ? 'center' : 'space-between',
        paddingTop: 1,
        gap: 4,
      }}>
      {visible.map(({id, label, active, onPress, Icon}) => (
        <Pressable
          key={id}
          onPress={onPress}
          style={({pressed}) => [
            {
              height: 36,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              paddingHorizontal: 12,
              borderRadius: 18,
              backgroundColor: active ? 'rgba(255, 255, 255, 0.20)' : 'transparent',
            },
            pressed && {backgroundColor: 'rgba(255, 255, 255, 0.24)', transform: [{scale: 0.94}]},
          ]}>
          <Icon size={18} color="#FFFFFF" />
          <Text
            numberOfLines={1}
            style={{
              color: '#FFFFFF',
              fontSize: 13,
              fontWeight: active ? '600' : '500',
              fontVariant: ['tabular-nums'],
            }}>
            {label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
};

export const VegaErrorOverlay: React.FC<{
  details: PlaybackErrorDetails;
  accentColor: string;
  hasNextServer: boolean;
  canRefreshLinks: boolean;
  refreshingLinks: boolean;
  decoderMode: 'hardware' | 'software';
  onRetrySame: () => void;
  onNextServer: () => void;
  onRefreshLinks: () => void;
  onSwitchDecoder: () => void;
  onOpenExternal: () => void;
}> = ({
  details,
  accentColor,
  hasNextServer,
  canRefreshLinks,
  refreshingLinks,
  decoderMode,
  onRetrySame,
  onNextServer,
  onRefreshLinks,
  onSwitchDecoder,
  onOpenExternal,
}) => (
  <View
    style={{
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(6, 7, 11, 0.88)',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 28,
      zIndex: 42,
    }}>
    <View
      style={{
        width: '100%',
        maxWidth: 500,
        borderRadius: 24,
        backgroundColor: 'rgba(18, 19, 26, 0.96)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.14)',
        padding: 20,
        gap: 12,
      }}>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: 'rgba(239,68,68,0.18)',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <AlertTriangle size={20} color="#F87171" />
        </View>
        <View style={{flex: 1}}>
          <Text numberOfLines={1} style={{color: '#FFFFFF', fontSize: 16, fontWeight: '800'}}>
            {details.title}
          </Text>
          {details.codeLabel ? (
            <Text style={{color: 'rgba(255,255,255,0.55)', fontSize: 11.5, fontWeight: '600'}}>
              Code {details.codeLabel} · {decoderMode.toUpperCase()} decoder
            </Text>
          ) : null}
        </View>
      </View>

      <Text style={{color: 'rgba(255,255,255,0.75)', fontSize: 12.5, lineHeight: 18}}>
        {details.summary}
      </Text>
      {details.rawMessage ? (
        <Text
          numberOfLines={2}
          style={{
            color: 'rgba(255,255,255,0.48)',
            fontSize: 11,
            fontFamily: 'monospace',
            backgroundColor: 'rgba(0,0,0,0.35)',
            padding: 8,
            borderRadius: 10,
          }}>
          {details.rawMessage}
        </Text>
      ) : null}

      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4}}>
        <Pressable
          onPress={onRetrySame}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: 18,
            backgroundColor: accentColor,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
          }}>
          <RotateCcw size={14} color="#111" />
          <Text style={{color: '#111', fontSize: 12.5, fontWeight: '800'}}>Retry</Text>
        </Pressable>

        {hasNextServer ? (
          <Pressable
            onPress={onNextServer}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 18,
              backgroundColor: 'rgba(255,255,255,0.16)',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}>
            <Server size={14} color="#FFF" />
            <Text style={{color: '#FFF', fontSize: 12.5, fontWeight: '700'}}>Next Server</Text>
          </Pressable>
        ) : null}

        {canRefreshLinks ? (
          <Pressable
            disabled={refreshingLinks}
            onPress={onRefreshLinks}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 18,
              backgroundColor: 'rgba(255,255,255,0.12)',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              opacity: refreshingLinks ? 0.55 : 1,
            }}>
            <RefreshCw size={14} color="#FFF" />
            <Text style={{color: '#FFF', fontSize: 12.5, fontWeight: '700'}}>
              {refreshingLinks ? 'Refreshing...' : 'Refresh Links'}
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={onSwitchDecoder}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: 18,
            backgroundColor: 'rgba(255,255,255,0.12)',
          }}>
          <Text style={{color: '#FFF', fontSize: 12.5, fontWeight: '700'}}>
            Use {decoderMode === 'hardware' ? 'SW' : 'HW'} Decoder
          </Text>
        </Pressable>

        <Pressable
          onPress={onOpenExternal}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: 18,
            backgroundColor: '#FFFFFF',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
          }}>
          <ExternalLink size={14} color="#111" />
          <Text style={{color: '#111', fontSize: 12.5, fontWeight: '800'}}>External</Text>
        </Pressable>
      </View>
    </View>
  </View>
);

export const VegaSourceColumns: React.FC<{
  streams: Stream[];
  selectedSrv: number;
  failedServers: Set<number>;
  videoTracks: Array<{index?: number; width?: number; height?: number; bitrate?: number}>;
  selectedVideoIdx: number | 'auto';
  accentColor: string;
  onSelectServer: (idx: number) => void;
  onSelectVideoTrack: (idx: number | 'auto') => void;
  onPickLocalFile: () => void;
}> = ({
  streams,
  selectedSrv,
  failedServers,
  videoTracks,
  selectedVideoIdx,
  onSelectServer,
  onSelectVideoTrack,
  onPickLocalFile,
}) => (
  <View style={{flexDirection: 'row', gap: 12, flex: 1}}>
    {/* Left column: Servers */}
    <View style={{flex: 1}}>
      <Text style={{color: '#FFF', fontSize: 14.5, fontWeight: '700', textAlign: 'center', marginBottom: 8}}>
        Server ({streams.length})
      </Text>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{gap: 7, paddingBottom: 14}}>
        {streams.length === 0 ? (
          <Text style={{color: 'rgba(255,255,255,0.55)', fontSize: 12.5, textAlign: 'center', paddingVertical: 16}}>
            No servers available
          </Text>
        ) : (
          streams.map((s, idx) => {
            const active = idx === selectedSrv;
            const failed = failedServers.has(idx);
            const subtitle = [s.quality, s.type?.toUpperCase(), failed ? 'Failed' : '']
              .filter(Boolean)
              .join(' · ') || 'Auto';
            return (
              <PlayerSheetRow
                key={`${s.server}_${idx}`}
                title={s.server || `Server ${idx + 1}`}
                subtitle={subtitle}
                selected={active}
                failed={failed}
                onPress={() => onSelectServer(idx)}
              />
            );
          })
        )}
        <Pressable
          onPress={onPickLocalFile}
          style={({pressed}) => [
            {
              paddingHorizontal: 14,
              paddingVertical: 11,
              borderRadius: 18,
              backgroundColor: 'rgba(255,255,255,0.08)',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 9,
            },
            pressed && {transform: [{scale: 0.97}], backgroundColor: 'rgba(255,255,255,0.20)'},
          ]}>
          <ListVideo size={16} color="#FFF" />
          <View style={{flex: 1}}>
            <Text numberOfLines={1} style={{color: '#FFF', fontWeight: '600', fontSize: 13.5}}>
              Local video
            </Text>
            <Text numberOfLines={1} style={{color: 'rgba(255,255,255,0.62)', fontSize: 11.5}}>
              Choose a file from this device
            </Text>
          </View>
        </Pressable>
      </ScrollView>
    </View>

    {/* Right column: Adaptive Video Quality */}
    <View style={{flex: 1}}>
      <Text style={{color: '#FFF', fontSize: 14.5, fontWeight: '700', textAlign: 'center', marginBottom: 8}}>
        Quality
      </Text>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{gap: 7, paddingBottom: 14}}>
        <PlayerSheetRow
          title="Auto (Adaptive)"
          subtitle="Adjusts to network speed"
          selected={selectedVideoIdx === 'auto'}
          onPress={() => onSelectVideoTrack('auto')}
        />
        {videoTracks
          .map((v, idx) => ({v, idx}))
          .sort((a, b) => (b.v.height || 0) - (a.v.height || 0))
          .map(({v, idx}) => (
            <PlayerSheetRow
              key={`${v.width}_${v.height}_${idx}`}
              title={v.height ? `${v.height}p` : `Track ${idx + 1}`}
              subtitle={v.bitrate ? `${(v.bitrate / 1000000).toFixed(1)} Mbps` : undefined}
              selected={selectedVideoIdx === idx}
              onPress={() => onSelectVideoTrack(idx)}
            />
          ))}
      </ScrollView>
    </View>
  </View>
);
