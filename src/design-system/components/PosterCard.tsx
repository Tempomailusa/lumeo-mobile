import React from 'react';
import {Image, Text, View} from 'react-native';
import Animated, {FadeInDown} from 'react-native-reanimated';
import {Check, Star} from 'lucide-react-native';
import {useLumeoTheme} from '../ThemeProvider';
import {RADIUS} from '../tokens';
import {AnimatedPressable} from './AnimatedPressable';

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
}

export const PosterCard: React.FC<PosterCardProps> = ({
  title,
  image,
  subtitle,
  rating,
  watched = false,
  progress = 0,
  width = 116,
  index,
  onPress,
  onLongPress,
}) => {
  const theme = useLumeoTheme();

  const content = (
    <AnimatedPressable
      onPress={onPress}
      onLongPress={onLongPress}
      scaleTo={0.96}
      style={{width}}>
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
          shadowColor: '#000',
          shadowOpacity: 0.35,
          shadowRadius: 14,
          shadowOffset: {width: 0, height: 8},
          elevation: 6,
        }}>
        {image ? (
          <Image
            source={{uri: image}}
            resizeMode="cover"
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
    </AnimatedPressable>
  );

  if (typeof index === 'number' && index < 8) {
    return (
      <Animated.View entering={FadeInDown.delay(index * 40).duration(340)}>
        {content}
      </Animated.View>
    );
  }

  return content;
};
