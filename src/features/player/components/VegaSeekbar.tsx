import React, {useCallback, useMemo, useRef, useState} from 'react';
import {Image, Pressable, Text, View, type LayoutChangeEvent} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import {runOnJS} from 'react-native-reanimated';
import type {SkipInterval} from '../../../engine/providers/types';

const PREVIEW_W = 156;
const PREVIEW_H = 88;

const fmtSec = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(r).padStart(2, '0')}`;
};

export interface VegaSeekbarProps {
  position: number;
  buffered: number;
  duration: number;
  showRemaining: boolean;
  onToggleRemaining: () => void;
  onScrubMove: (targetSec: number) => void;
  onScrubEnd: (targetSec: number) => void;
  accentColor: string;
  thumbUri?: string;
  skips?: SkipInterval[];
}

export const VegaSeekbar: React.FC<VegaSeekbarProps> = ({
  position,
  buffered,
  duration,
  showRemaining,
  onToggleRemaining,
  onScrubMove,
  onScrubEnd,
  accentColor,
  thumbUri,
  skips,
}) => {
  const [trackWidth, setTrackWidth] = useState(0);
  const [scrubSec, setScrubSec] = useState<number | null>(null);
  const scrubStartRef = useRef(0);
  const trackWidthRef = useRef(0);
  trackWidthRef.current = trackWidth;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const positionRef = useRef(position);
  positionRef.current = position;
  const onScrubMoveRef = useRef(onScrubMove);
  onScrubMoveRef.current = onScrubMove;
  const onScrubEndRef = useRef(onScrubEnd);
  onScrubEndRef.current = onScrubEnd;

  const displayPos = scrubSec ?? position;
  const ratio = duration > 0 ? Math.max(0, Math.min(1, displayPos / duration)) : 0;
  const bufferedRatio = duration > 0 ? Math.max(0, Math.min(1, buffered / duration)) : 0;
  const thumbX = trackWidth > 0 ? ratio * trackWidth : 0;
  const previewLeft = Math.max(0, Math.min(Math.max(0, trackWidth - PREVIEW_W), thumbX - PREVIEW_W / 2));
  const pillWidth = 84;
  const pillLeft = Math.max(0, Math.min(Math.max(0, trackWidth - pillWidth), thumbX - pillWidth / 2));

  const beginScrub = useCallback((x: number) => {
    const w = Math.max(1, trackWidthRef.current);
    const d = durationRef.current;
    scrubStartRef.current = positionRef.current;
    if (d <= 0) return;
    const sec = Math.max(0, Math.min(1, x / w)) * d;
    setScrubSec(sec);
    onScrubMoveRef.current(sec);
  }, []);

  const moveScrub = useCallback((x: number) => {
    const w = Math.max(1, trackWidthRef.current);
    const d = durationRef.current;
    if (d <= 0) return;
    const sec = Math.max(0, Math.min(1, x / w)) * d;
    setScrubSec(sec);
    onScrubMoveRef.current(sec);
  }, []);

  const endScrub = useCallback((x: number) => {
    const w = Math.max(1, trackWidthRef.current);
    const d = durationRef.current;
    const sec = d > 0 ? Math.max(0, Math.min(1, x / w)) * d : 0;
    setScrubSec(null);
    if (d > 0) onScrubEndRef.current(sec);
  }, []);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .onStart(e => {
          'worklet';
          runOnJS(beginScrub)(e.x);
        })
        .onUpdate(e => {
          'worklet';
          runOnJS(moveScrub)(e.x);
        })
        .onEnd(e => {
          'worklet';
          runOnJS(endScrub)(e.x);
        })
        .onFinalize(() => {
          'worklet';
          runOnJS(setScrubSec)(null);
        }),
    [beginScrub, moveScrub, endScrub],
  );

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - trackWidth) > 1) {
      setTrackWidth(w);
    }
  };

  const delta = scrubSec !== null ? Math.round(scrubSec - scrubStartRef.current) : 0;

  return (
    <View style={{flexDirection: 'row', alignItems: 'center', gap: 12, overflow: 'visible'}}>
      <Text
        allowFontScaling={false}
        style={{
          color: 'rgba(255,255,255,0.78)',
          fontSize: 12,
          fontWeight: '600',
          fontVariant: ['tabular-nums'],
          minWidth: 44,
        }}>
        {fmtSec(displayPos)}
      </Text>

      <View style={{flex: 1, position: 'relative', overflow: 'visible'}} onLayout={handleTrackLayout}>
        {scrubSec !== null && trackWidth > 0 ? (
          thumbUri ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                bottom: 36,
                left: previewLeft,
                width: PREVIEW_W,
                height: PREVIEW_H,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.34)',
                backgroundColor: 'rgba(18,20,26,0.92)',
                overflow: 'hidden',
                zIndex: 90,
                elevation: 16,
              }}>
              <Image source={{uri: thumbUri}} style={{width: '100%', height: '100%'}} resizeMode="cover" />
              <View
                style={{
                  position: 'absolute',
                  right: 6,
                  bottom: 5,
                  paddingHorizontal: 7,
                  paddingVertical: 3,
                  borderRadius: 8,
                  backgroundColor: 'rgba(0,0,0,0.78)',
                }}>
                <Text style={{color: '#FFFFFF', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums']}}>
                  {fmtSec(scrubSec)}
                  {Math.abs(delta) >= 1 ? ` (${delta > 0 ? '+' : '-'}${fmtSec(Math.abs(delta))})` : ''}
                </Text>
              </View>
            </View>
          ) : (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                bottom: 36,
                left: pillLeft,
                minWidth: pillWidth,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.34)',
                backgroundColor: 'rgba(18,20,28,0.92)',
                alignItems: 'center',
                zIndex: 90,
                elevation: 16,
              }}>
              <Text style={{color: '#FFFFFF', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums']}}>
                {fmtSec(scrubSec)}
                {Math.abs(delta) >= 1 ? ` (${delta > 0 ? '+' : '-'}${fmtSec(Math.abs(delta))})` : ''}
              </Text>
            </View>
          )
        ) : null}

        <GestureDetector gesture={pan}>
          <Pressable
            onPress={e => {
              const w = Math.max(1, trackWidthRef.current);
              if (durationRef.current > 0) {
                const sec = Math.max(0, Math.min(1, e.nativeEvent.locationX / w)) * durationRef.current;
                onScrubEnd(sec);
              }
            }}
            style={{height: 24, justifyContent: 'center'}}>
            <View
              pointerEvents="none"
              style={{
                height: scrubSec !== null ? 7 : 4,
                borderRadius: 4,
                backgroundColor: 'rgba(255,255,255,0.24)',
                overflow: 'hidden',
              }}>
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: `${bufferedRatio * 100}%`,
                  backgroundColor: 'rgba(255,255,255,0.34)',
                }}
              />
              <View
                style={{
                  width: `${ratio * 100}%`,
                  height: '100%',
                  backgroundColor: '#FFFFFF',
                }}
              />
              {duration > 0 && trackWidth > 0 && skips?.length
                ? skips.map((s, idx) => (
                    <React.Fragment key={`${s.from}_${idx}`}>
                      {s.from > 0 && s.from < duration ? (
                        <View
                          style={{
                            position: 'absolute',
                            left: (s.from / duration) * trackWidth - 1.5,
                            top: 0,
                            width: 3,
                            height: 4,
                            backgroundColor: accentColor || '#FFB454',
                          }}
                        />
                      ) : null}
                      {s.to > 0 && s.to < duration ? (
                        <View
                          style={{
                            position: 'absolute',
                            left: (s.to / duration) * trackWidth - 1.5,
                            top: 0,
                            width: 3,
                            height: 4,
                            backgroundColor: accentColor || '#FFB454',
                          }}
                        />
                      ) : null}
                    </React.Fragment>
                  ))
                : null}
            </View>
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: thumbX,
                marginLeft: scrubSec !== null ? -9 : -6.5,
                width: scrubSec !== null ? 18 : 13,
                height: scrubSec !== null ? 18 : 13,
                borderRadius: 9,
                backgroundColor: '#FFFFFF',
              }}
            />
          </Pressable>
        </GestureDetector>
      </View>

      <Pressable onPress={onToggleRemaining} hitSlop={12}>
        <Text
          allowFontScaling={false}
          style={{
            color: 'rgba(255,255,255,0.78)',
            fontSize: 12,
            fontWeight: '600',
            fontVariant: ['tabular-nums'],
            minWidth: 46,
            textAlign: 'right',
          }}>
          {showRemaining ? `-${fmtSec(Math.max(0, duration - displayPos))}` : fmtSec(duration)}
        </Text>
      </Pressable>
    </View>
  );
};
