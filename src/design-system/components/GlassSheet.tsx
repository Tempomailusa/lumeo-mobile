import React from 'react';
import {Modal, Pressable, StyleSheet, Text, View, type ViewStyle} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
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
  const isDark = theme.mode === 'dark';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      hardwareAccelerated
      onRequestClose={onClose}>
      <View style={styles.rootWrap} pointerEvents="box-none">
        <Animated.View
          entering={FadeIn.duration(180)}
          style={styles.scrim}>
          <Pressable onPress={onClose} style={styles.flexOne} />
        </Animated.View>

        <Animated.View
          entering={SlideInDown.duration(250).easing(Easing.bezier(0.22, 1.08, 0.36, 1))}
          style={[
            styles.sheetContainer,
            {
              backgroundColor: theme.sheet,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(17, 19, 25, 0.10)',
              borderTopColor: theme.topHighlight,
              paddingBottom: Math.max(12, insets.bottom),
            },
            contentStyle,
          ]}>
          {/* Apple iOS 26 Meniscus Top Specular Catchlight */}
          <LinearGradient
            pointerEvents="none"
            colors={
              isDark
                ? ['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0)']
                : ['rgba(255,255,255,0.92)', 'rgba(255,255,255,0.28)', 'rgba(255,255,255,0)']
            }
            start={{x: 0.12, y: 0}}
            end={{x: 0.85, y: 1}}
            style={styles.specularOverlay}
          />

          <View style={[styles.grabber, {backgroundColor: theme.border}]} />

          {title ? (
            <Text style={[styles.title, {color: theme.text}]}>{title}</Text>
          ) : null}
          {subtitle ? (
            <Text style={[styles.subtitle, {color: theme.muted}]}>{subtitle}</Text>
          ) : null}

          {children}
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  rootWrap: {
    flex: 1,
    justifyContent: 'flex-end',
    margin: 0,
  },
  flexOne: {
    flex: 1,
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
  },
  sheetContainer: {
    width: '100%',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderTopWidth: 1.25,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    overflow: 'hidden',
    elevation: 24,
  },
  specularOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 110,
  },
  grabber: {
    width: 42,
    height: 4.5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    marginBottom: 12,
  },
});
