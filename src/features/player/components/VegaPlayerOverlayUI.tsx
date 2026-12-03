import React from 'react';
import {Pressable, ScrollView, Text, View} from 'react-native';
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
  accentColor,
}) => {
  const visible = items.filter(i => i.visible);
  if (visible.length === 0) return null;
  return (
    <View
      style={{
        width: '100%',
        borderRadius: 24,
        backgroundColor: 'rgba(14, 15, 22, 0.74)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.14)',
        overflow: 'hidden',
      }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        bounces={false}
        contentContainerStyle={{
          flexGrow: 1,
          minWidth: '100%',
          alignItems: 'center',
          justifyContent: visible.length <= 1 ? 'center' : 'space-evenly',
          paddingHorizontal: 10,
          gap: 8,
        }}>
        {visible.map(({id, label, active, onPress, Icon}) => (
          <Pressable
            key={id}
            onPress={onPress}
            style={{
              minHeight: 44,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingHorizontal: 10,
              borderRadius: 16,
              backgroundColor: active ? 'rgba(255, 181, 46, 0.14)' : 'transparent',
            }}>
            <Icon size={18} color={active ? accentColor : 'rgba(255,255,255,0.82)'} />
            <Text
              numberOfLines={1}
              style={{
                color: active ? accentColor : 'rgba(255,255,255,0.86)',
                fontSize: 12,
                fontWeight: active ? '800' : '600',
              }}>
              {label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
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
  accentColor,
  onSelectServer,
  onSelectVideoTrack,
  onPickLocalFile,
}) => (
  <View style={{flexDirection: 'row', gap: 12, flex: 1}}>
    {/* Left column: Servers */}
    <View style={{flex: 1}}>
      <Text style={{color: '#FFF', fontSize: 15, fontWeight: '800', textAlign: 'center', marginBottom: 8}}>
        Servers ({streams.length})
      </Text>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{gap: 8, paddingBottom: 14}}>
        {streams.length === 0 ? (
          <Text style={{color: 'rgba(255,255,255,0.55)', fontSize: 12.5, textAlign: 'center', paddingVertical: 16}}>
            No servers available
          </Text>
        ) : (
          streams.map((s, idx) => {
            const active = idx === selectedSrv;
            const failed = failedServers.has(idx);
            return (
              <Pressable
                key={`${s.server}_${idx}`}
                onPress={() => onSelectServer(idx)}
                style={{
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: active ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                  borderWidth: 1,
                  borderColor: active ? accentColor : 'rgba(255,255,255,0.1)',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}>
                <View style={{flex: 1, paddingRight: 8}}>
                  <Text numberOfLines={1} style={{color: '#FFF', fontWeight: '700', fontSize: 13.5}}>
                    {s.server || `Server ${idx + 1}`}
                  </Text>
                  <Text numberOfLines={1} style={{color: failed ? '#F87171' : 'rgba(255,255,255,0.6)', fontSize: 11.5}}>
                    {[s.quality, s.type?.toUpperCase(), failed ? 'Failed' : '']
                      .filter(Boolean)
                      .join(' · ') || 'Auto'}
                  </Text>
                </View>
                {active ? <Check size={16} color={accentColor} /> : null}
              </Pressable>
            );
          })
        )}
        <Pressable
          onPress={onPickLocalFile}
          style={{
            padding: 12,
            borderRadius: 14,
            backgroundColor: 'rgba(255,255,255,0.08)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.14)',
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}>
          <ListVideo size={16} color="#FFF" />
          <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>Play local video file...</Text>
        </Pressable>
      </ScrollView>
    </View>

    {/* Right column: Adaptive Video Quality */}
    <View style={{flex: 1}}>
      <Text style={{color: '#FFF', fontSize: 15, fontWeight: '800', textAlign: 'center', marginBottom: 8}}>
        Quality
      </Text>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{gap: 8, paddingBottom: 14}}>
        <Pressable
          onPress={() => onSelectVideoTrack('auto')}
          style={{
            padding: 12,
            borderRadius: 14,
            backgroundColor: selectedVideoIdx === 'auto' ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
            borderWidth: 1,
            borderColor: selectedVideoIdx === 'auto' ? accentColor : 'rgba(255,255,255,0.1)',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
          <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13.5}}>Auto (Adaptive)</Text>
          {selectedVideoIdx === 'auto' ? <Check size={16} color={accentColor} /> : null}
        </Pressable>
        {videoTracks
          .map((v, idx) => ({v, idx}))
          .sort((a, b) => (b.v.height || 0) - (a.v.height || 0))
          .map(({v, idx}) => {
            const active = selectedVideoIdx === idx;
            return (
              <Pressable
                key={`${v.width}_${v.height}_${idx}`}
                onPress={() => onSelectVideoTrack(idx)}
                style={{
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: active ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                  borderWidth: 1,
                  borderColor: active ? accentColor : 'rgba(255,255,255,0.1)',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}>
                <View>
                  <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13.5}}>
                    {v.height ? `${v.height}p` : `Track ${idx + 1}`}
                  </Text>
                  {v.bitrate ? (
                    <Text style={{color: 'rgba(255,255,255,0.58)', fontSize: 11}}>
                      {(v.bitrate / 1000000).toFixed(1)} Mbps
                    </Text>
                  ) : null}
                </View>
                {active ? <Check size={16} color={accentColor} /> : null}
              </Pressable>
            );
          })}
      </ScrollView>
    </View>
  </View>
);
