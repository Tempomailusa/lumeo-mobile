import React from 'react';
import {Image, Pressable, Text, View} from 'react-native';
import {Check, Star} from 'lucide-react-native';
import {useLumeoTheme} from '../ThemeProvider';
import {RADIUS} from '../tokens';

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

    return (
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        onPressOut={onPressOut}
        style={({pressed}) => ({
          width,
          opacity: pressed ? 0.86 : 1,
          transform: [{scale: pressed ? 0.97 : 1}],
        })}>
        <View
          style={{
            width: '100%',
            aspectRatio: 2 / 3,
            borderRadius: RADIUS.poster,
            overflow: 'hidden',
            backgroundColor: theme.glass,
            borderWidth: 1,
            borderColor: theme.border,
            borderTopColor: theme.topHighlight,
          }}>
          {image ? (
            <Image
              source={{uri: image}}
              resizeMode="cover"
              resizeMethod="resize"
              fadeDuration={0}
              style={{width: '100%', height: '100%'}}
            />
          ) : null}

          {rating ? (
            <View
              style={{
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
              }}>
              <Star size={10} color={theme.star} fill={theme.star} />
              <Text style={{color: '#FFFFFF', fontSize: 10.5, fontWeight: '700'}}>
                {String(rating)}
              </Text>
            </View>
          ) : null}

          {watched ? (
            <View
              style={{
                position: 'absolute',
                left: 6,
                top: 6,
                width: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: theme.navActiveBg,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Check size={13} color={theme.navActiveText} strokeWidth={3} />
            </View>
          ) : null}

          {progress > 0 && progress < 1 ? (
            <View
              style={{
                position: 'absolute',
                left: 8,
                right: 8,
                bottom: 8,
                height: 4,
                borderRadius: 2,
                backgroundColor: 'rgba(255,255,255,0.28)',
                overflow: 'hidden',
              }}>
              <View
                style={{
                  width: `${Math.round(progress * 100)}%`,
                  height: '100%',
                  backgroundColor: theme.amberEnd,
                }}
              />
            </View>
          ) : null}
        </View>

        <Text
          numberOfLines={1}
          style={{
            color: theme.text,
            fontSize: 13.5,
            fontWeight: '700',
            marginTop: 8,
            letterSpacing: -0.1,
          }}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={{
              color: theme.muted,
              fontSize: 12,
              fontWeight: '500',
              marginTop: 1,
            }}>
            {subtitle}
          </Text>
        ) : null}
      </Pressable>
    );
  },
);
