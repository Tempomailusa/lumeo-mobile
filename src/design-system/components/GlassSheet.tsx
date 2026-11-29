import React from 'react';
import {Modal, Pressable, Text, View, type ViewStyle} from 'react-native';
import Animated, {Easing, FadeIn, SlideInDown} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useLumeoTheme} from '../ThemeProvider';

interface GlassSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  contentStyle?: ViewStyle;
}

export const GlassSheet: React.FC<GlassSheetProps> = ({
  visible,
  onClose,
  title,
  subtitle,
  children,
  contentStyle,
}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <View style={{flex: 1, justifyContent: 'flex-end'}}>
        <Animated.View
          entering={FadeIn.duration(200)}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.68)',
          }}>
          <Pressable onPress={onClose} style={{flex: 1}} />
        </Animated.View>
        <Animated.View
          entering={SlideInDown.duration(240).easing(Easing.out(Easing.cubic))}
          style={[
            {
              backgroundColor: theme.sheet,
              borderTopLeftRadius: 32,
              borderTopRightRadius: 32,
              borderTopWidth: 1,
              borderColor: theme.topHighlight,
              paddingHorizontal: 18,
              paddingTop: 12,
              paddingBottom: Math.max(24, insets.bottom + 14),
            },
            contentStyle,
          ]}>
          <View
            style={{
              width: 44,
              height: 5,
              borderRadius: 3,
              backgroundColor: theme.border,
              alignSelf: 'center',
              marginBottom: 16,
            }}
          />
          {title ? (
            <Text
              style={{
                color: theme.text,
                fontSize: 22,
                fontWeight: '800',
                letterSpacing: -0.4,
              }}>
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text
              style={{
                color: theme.muted,
                fontSize: 13.5,
                marginTop: 3,
                marginBottom: 16,
              }}>
              {subtitle}
            </Text>
          ) : null}
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
};
