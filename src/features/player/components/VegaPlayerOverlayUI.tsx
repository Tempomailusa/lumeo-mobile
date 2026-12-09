import React from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {
  AlertTriangle,
  Check,
  FolderOpen,
  RefreshCw,
  RotateCcw,
  Server,
  ExternalLink,
} from 'lucide-react-native';
import type {PlaybackErrorDetails} from '../../../engine/player/playbackErrorRetry';
import type {Stream} from '../../../engine/providers/types';

/**
 * Clean translucent Apple Liquid Glass container for React Native Android overlays.
 * Uses explicit borderRadius on LinearGradient and avoids Android shadow artifacts
 * so circular and pill surfaces clip crisply at 60fps.
 */
export const PlayerGlassSurface: React.FC<{
  children?: React.ReactNode;
  radius: number;
  baseBg?: string;
  borderColor?: string;
  clipContent?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({
  children,
  radius,
  baseBg = 'rgba(20, 22, 28, 0.44)',
  borderColor = 'rgba(255, 255, 255, 0.18)',
  clipContent = true,
  style,
}) => (
  <View
    style={[
      {
        borderRadius: radius,
        backgroundColor: baseBg,
        borderWidth: 1,
        borderColor,
        overflow: clipContent ? 'hidden' : 'visible',
      },
      style,
    ]}>
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {borderRadius: radius, overflow: 'hidden'},
      ]}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0.08)']}
        locations={[0, 0.45, 1]}
        start={{x: 0.05, y: 0}}
        end={{x: 0.92, y: 1}}
        style={[StyleSheet.absoluteFill, {borderRadius: radius}]}
      />
    </View>
    {children}
  </View>
);

export const PlayerSheetCard: React.FC<{
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({children, style}) => (
  <View
    style={[
      {
        borderRadius: 15,
        backgroundColor: 'rgba(255,255,255,0.065)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
      },
      style,
    ]}>
    {children}
  </View>
);

export const PlayerSheetSectionLabel: React.FC<{label: string}> = ({label}) => (
  <Text
    style={{
      color: 'rgba(255,255,255,0.62)',
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.6,
      textTransform: 'uppercase',
      marginTop: 4,
      marginBottom: 2,
    }}>
    {label}
  </Text>
);

export const PlayerSheetPill: React.FC<{
  label: string;
  selected?: boolean;
  onPress: () => void;
  flex?: boolean;
  disabled?: boolean;
}> = ({label, selected = false, onPress, flex = false, disabled = false}) => (
  <Pressable
    disabled={disabled}
    onPress={onPress}
    style={[
      flex ? {flex: 1} : undefined,
      {
        paddingHorizontal: flex ? 10 : 13,
        paddingVertical: 10,
        borderRadius: 14,
        backgroundColor: selected ? 'rgba(255,255,255,0.17)' : 'rgba(255,255,255,0.06)',
        borderWidth: 1.4,
        borderColor: selected ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.11)',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        opacity: disabled ? 0.55 : 1,
      },
    ]}>
    {selected ? (
      <View
        style={{
          width: 15,
          height: 15,
          borderRadius: 7.5,
          backgroundColor: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Check size={9.5} strokeWidth={3.2} color="#111111" />
      </View>
    ) : null}
    <Text
      numberOfLines={1}
      style={{
        color: '#FFFFFF',
        fontWeight: selected ? '700' : '600',
        fontSize: 12,
      }}>
      {label}
    </Text>
  </Pressable>
);

export const PlayerSheetRow: React.FC<{
  title: string;
  subtitle?: string;
  leftIcon?: React.ReactNode;
  selected?: boolean;
  failed?: boolean;
  onPress: () => void;
}> = ({title, subtitle, leftIcon, selected = false, failed = false, onPress}) => (
  /* Wrap inner View inside Pressable with plain object styles so NativeWind never drops row layout */
  <Pressable onPress={onPress} style={{marginBottom: 7}}>
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 13,
        paddingVertical: 10,
        borderRadius: 14,
        backgroundColor: selected ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.055)',
        borderWidth: 1.5,
        borderColor: selected ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.08)',
        gap: 11,
      }}>
      {leftIcon ? (
        <View style={{minWidth: 24, height: 24, alignItems: 'center', justifyContent: 'center'}}>
          {leftIcon}
        </View>
      ) : null}
      <View style={{flex: 1, minWidth: 0}}>
        <Text numberOfLines={1} style={{color: '#FFFFFF', fontSize: 13.5, fontWeight: '600'}}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={{
              color: failed ? '#F87171' : 'rgba(255,255,255,0.66)',
              fontSize: 11.5,
              marginTop: 2,
            }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {selected ? (
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: 10,
            backgroundColor: '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Check size={12} strokeWidth={3} color="#111111" />
        </View>
      ) : null}
    </View>
  </Pressable>
);

export interface BottomBarItem {
  id: string;
  label: string;
  badge?: string;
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
        gap: 4,
      }}>
      {visible.map(({id, label, badge, active, onPress, Icon}) => (
        <Pressable key={id} onPress={onPress}>
          <View
            style={{
              height: 32,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingHorizontal: 11,
              borderRadius: 16,
              backgroundColor: active ? 'rgba(255, 255, 255, 0.20)' : 'transparent',
            }}>
            {badge ? (
              <View
                style={{
                  paddingHorizontal: 4,
                  paddingVertical: 1.5,
                  borderRadius: 4,
                  borderWidth: 1.3,
                  borderColor: 'rgba(255,255,255,0.88)',
                }}>
                <Text style={{color: '#FFFFFF', fontSize: 9.5, fontWeight: '800', lineHeight: 11}}>
                  {badge}
                </Text>
              </View>
            ) : (
              <Icon size={17} color="#FFFFFF" />
            )}
            <Text
              numberOfLines={1}
              style={{
                color: '#FFFFFF',
                fontSize: 12.5,
                fontWeight: active ? '600' : '500',
                fontVariant: ['tabular-nums'],
              }}>
              {label}
            </Text>
          </View>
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
        <Pressable onPress={onRetrySame}>
          <View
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
          </View>
        </Pressable>

        {hasNextServer ? (
          <Pressable onPress={onNextServer}>
            <View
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
            </View>
          </Pressable>
        ) : null}

        {canRefreshLinks ? (
          <Pressable disabled={refreshingLinks} onPress={onRefreshLinks}>
            <View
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
            </View>
          </Pressable>
        ) : null}

        <Pressable onPress={onSwitchDecoder}>
          <View
            style={{
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 18,
              backgroundColor: 'rgba(255,255,255,0.12)',
            }}>
            <Text style={{color: '#FFF', fontSize: 12.5, fontWeight: '700'}}>
              Use {decoderMode === 'hardware' ? 'SW' : 'HW'} Decoder
            </Text>
          </View>
        </Pressable>

        <Pressable onPress={onOpenExternal}>
          <View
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
          </View>
        </Pressable>
      </View>
    </View>
  </View>
);

const QualityBadgeIcon: React.FC<{label: string}> = ({label}) => (
  <View
    style={{
      paddingHorizontal: 5,
      paddingVertical: 2,
      borderRadius: 5,
      borderWidth: 1.4,
      borderColor: 'rgba(255,255,255,0.72)',
    }}>
    <Text style={{color: '#FFFFFF', fontSize: 9.5, fontWeight: '800', lineHeight: 11}}>{label}</Text>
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
  <View style={{flexDirection: 'row', gap: 14, flex: 1}}>
    {/* Left column: Servers */}
    <View style={{flex: 1}}>
      <Text style={{color: '#FFF', fontSize: 14.5, fontWeight: '700', textAlign: 'center', marginBottom: 10}}>
        Server
      </Text>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom: 12}}>
        {streams.length === 0 ? (
          <Text style={{color: 'rgba(255,255,255,0.55)', fontSize: 12.5, textAlign: 'center', paddingVertical: 16}}>
            No servers available
          </Text>
        ) : (
          streams.map((s, idx) => {
            const active = idx === selectedSrv;
            const failed = failedServers.has(idx);
            const subtitle =
              [s.quality, s.type?.toUpperCase(), failed ? 'Failed' : ''].filter(Boolean).join(' · ') || 'Direct';
            return (
              <PlayerSheetRow
                key={`${s.server}_${idx}`}
                title={s.server || `Server ${idx + 1}`}
                subtitle={subtitle}
                leftIcon={<Server size={16} color="rgba(255,255,255,0.75)" />}
                selected={active}
                failed={failed}
                onPress={() => onSelectServer(idx)}
              />
            );
          })
        )}
        <View style={{height: 1, backgroundColor: 'rgba(255,255,255,0.10)', marginVertical: 4, marginBottom: 9}} />
        <PlayerSheetRow
          title="Local video"
          subtitle="Choose a file from this device"
          leftIcon={<FolderOpen size={16} color="rgba(255,255,255,0.75)" />}
          onPress={onPickLocalFile}
        />
      </ScrollView>
    </View>

    {/* Crisp vertical divider matching Original Vega + Preview */}
    <View style={{width: 1, backgroundColor: 'rgba(255,255,255,0.16)'}} />

    {/* Right column: Adaptive Video Quality */}
    <View style={{flex: 1}}>
      <Text style={{color: '#FFF', fontSize: 14.5, fontWeight: '700', textAlign: 'center', marginBottom: 4}}>
        Quality
      </Text>
      <Text
        style={{
          color: 'rgba(255,255,255,0.46)',
          fontSize: 11.5,
          textAlign: 'center',
          marginBottom: 10,
        }}>
        {videoTracks.length > 0 ? 'Stream resolution & bitrate' : 'Single adaptive quality'}
      </Text>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom: 12}}>
        <PlayerSheetRow
          title="Auto (Adaptive)"
          subtitle="Matches connection speed"
          leftIcon={<QualityBadgeIcon label="AUTO" />}
          selected={selectedVideoIdx === 'auto'}
          onPress={() => onSelectVideoTrack('auto')}
        />
        {videoTracks
          .map((v, idx) => ({v, idx}))
          .sort((a, b) => (b.v.height || 0) - (a.v.height || 0))
          .map(({v, idx}) => {
            const h = v.height || 0;
            const badge = h >= 2000 ? '4K' : h >= 700 ? 'HD' : 'SD';
            const dims = v.width && v.height ? `${v.width}×${v.height}` : undefined;
            const mbps = v.bitrate ? `${(v.bitrate / 1000000).toFixed(1)} Mbps` : undefined;
            return (
              <PlayerSheetRow
                key={`${v.width}_${v.height}_${idx}`}
                title={v.height ? `${v.height}p` : `Track ${idx + 1}`}
                subtitle={[dims, mbps].filter(Boolean).join(' · ') || undefined}
                leftIcon={<QualityBadgeIcon label={badge} />}
                selected={selectedVideoIdx === idx}
                onPress={() => onSelectVideoTrack(idx)}
              />
            );
          })}
      </ScrollView>
    </View>
  </View>
);
