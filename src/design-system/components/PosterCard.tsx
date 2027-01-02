import React, {useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {Image} from 'expo-image';
import {Check, Film, Star} from 'lucide-react-native';
import {useLumeoTheme} from '../ThemeProvider';
import {sanitizeDisplayTitle} from '../../engine/providers/sourceMatcher';
import {RADIUS} from '../tokens';

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.poster,
    overflow: 'hidden',
    borderWidth: 1,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  fallbackCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  ratingBadge: {
    position: 'absolute',
    right: 6,
    top: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: 'rgba(11,11,15,0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  watchedBadge: {
    position: 'absolute',
    left: 6,
    top: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.28)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  title: {
    fontSize: 13.5,
    fontWeight: '700',
    marginTop: 8,
    letterSpacing: -0.1,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
});

interface PosterCardProps {
  title: string;
  image?: string;
  subtitle?: string;
  rating?: string | number;
  watched?: boolean;
  progress?: number; // 0..1
  width?: number;
  index?: number;
  onPress: () => void;
  onLongPress?: () => void;
  onPressOut?: () => void;
}

export const PosterCard: React.FC<PosterCardProps> = React.memo(
  ({
    title,
    image,
    subtitle,
    rating,
    watched = false,
    progress = 0,
    width = 116,
    onPress,
    onLongPress,
    onPressOut,
  }) => {
    const theme = useLumeoTheme();
    const cardHeight = Math.round(width * 1.5);
    const [imgFailed, setImgFailed] = useState(false);
    const safeTitle = sanitizeDisplayTitle(title) || title;

    useEffect(() => {
      setImgFailed(false);
    }, [image]);

    return (
      <Pressable
        hitSlop={4}
        onPress={onPress}
        onLongPress={onLongPress}
        onPressOut={onPressOut}
        style={{
          width,
          minWidth: width,
          maxWidth: width,
          flexShrink: 0,
          flexGrow: 0,
        }}>
        <View
          style={[
            styles.card,
            {
              width,
              height: cardHeight,
              backgroundColor: theme.glass,
              borderColor: theme.border,
              borderTopColor: theme.topHighlight,
            },
          ]}>
          {image && !imgFailed ? (
            <Image
              source={{uri: image}}
              recyclingKey={image}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={0}
              onError={() => setImgFailed(true)}
              style={styles.image}
            />
          ) : (
            <View style={styles.fallbackCenter}>
              <Film size={22} color={theme.muted} strokeWidth={1.6} />
            </View>
          )}

          {rating ? (
            <View style={styles.ratingBadge}>
              <Star size={10} color={theme.star} fill={theme.star} />
              <Text style={styles.ratingText}>{String(rating)}</Text>
            </View>
          ) : null}

          {watched ? (
            <View style={[styles.watchedBadge, {backgroundColor: theme.navActiveBg}]}>
              <Check size={13} color={theme.navActiveText} strokeWidth={3} />
            </View>
          ) : null}

          {progress > 0 && progress < 1 ? (
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.round(progress * 100)}%`,
                    backgroundColor: theme.amberEnd,
                  },
                ]}
              />
            </View>
          ) : null}
        </View>

        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[styles.title, {color: theme.text, width, maxWidth: width}]}>
          {safeTitle}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[styles.subtitle, {color: theme.muted, width, maxWidth: width}]}>
            {subtitle}
          </Text>
        ) : null}
      </Pressable>
    );
  },
);
