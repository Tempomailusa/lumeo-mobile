import React from 'react';
import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import {Check, Star} from 'lucide-react-native';
import {useLumeoTheme} from '../ThemeProvider';
import {RADIUS} from '../tokens';

const styles = StyleSheet.create({
  root: {
    flexShrink: 0,
  },
  rootPressed: {
    opacity: 0.86,
    transform: [{scale: 0.97}],
  },
  card: {
    borderRadius: RADIUS.poster,
    overflow: 'hidden',
    borderWidth: 1,
  },
  image: {
    width: '100%',
    height: '100%',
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

    return (
      <Pressable
        hitSlop={4}
        onPress={onPress}
        onLongPress={onLongPress}
        onPressOut={onPressOut}
        style={({pressed}) => [styles.root, {width}, pressed && styles.rootPressed]}>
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
          {image ? (
            <Image
              source={{uri: image}}
              resizeMode="cover"
              resizeMethod="resize"
              fadeDuration={0}
              style={styles.image}
            />
          ) : null}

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

        <Text numberOfLines={1} style={[styles.title, {color: theme.text}]}>
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} style={[styles.subtitle, {color: theme.muted}]}>
            {subtitle}
          </Text>
        ) : null}
      </Pressable>
    );
  },
);
