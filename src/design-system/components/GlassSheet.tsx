import React from 'react';
import {Modal, Pressable, StyleSheet, Text, View, type ViewStyle} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {Easing, FadeIn, SlideInDown, ZoomIn} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useLumeoTheme} from '../ThemeProvider';

interface GlassSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  variant?: 'sheet' | 'popup';
  children: React.ReactNode;
  contentStyle?: ViewStyle;
}

export const GlassSheet: React.FC<GlassSheetProps> = ({
  visible,
  onClose,
  title,
  subtitle,
  variant = 'sheet',
  children,
  contentStyle,
}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const isDark = theme.mode === 'dark';
  const isPopup = variant === 'popup';

  return (
    <Modal
      visible={visible}
      transparent
      presentationStyle="overFullScreen"
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      hardwareAccelerated
      onRequestClose={onClose}>
      <View
        style={[
          styles.rootWrap,
          isPopup ? styles.rootPopup : styles.rootSheet,
        ]}
        pointerEvents="box-none">
        <Animated.View
          entering={FadeIn.duration(170)}
          style={styles.scrim}>
          <Pressable onPress={onClose} style={styles.flexOne} />
        </Animated.View>

        <Animated.View
          entering={
            isPopup
              ? ZoomIn.duration(210).easing(Easing.bezier(0.22, 1.08, 0.36, 1))
              : SlideInDown.duration(240).easing(Easing.bezier(0.22, 1.08, 0.36, 1))
          }
          style={[
            isPopup ? styles.popupContainer : styles.sheetContainer,
            {
              backgroundColor: theme.sheet,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(17, 19, 25, 0.12)',
              borderTopColor: theme.topHighlight,
              paddingBottom: isPopup ? 18 : Math.max(20, insets.bottom + 10),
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

          {!isPopup ? <View style={[styles.grabber, {backgroundColor: theme.border}]} /> : null}

          {title ? (
            <Text style={[styles.title, isPopup && styles.popupTitle, {color: theme.text}]}>
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text style={[styles.subtitle, isPopup && styles.popupSubtitle, {color: theme.muted}]}>
              {subtitle}
            </Text>
          ) : null}

          {children}
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  rootWrap: {
    ...StyleSheet.absoluteFill,
    margin: 0,
  },
  rootSheet: {
    justifyContent: 'flex-end',
  },
  rootPopup: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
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
  popupContainer: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '78%',
    borderRadius: 28,
    borderWidth: 1.25,
    paddingHorizontal: 18,
    paddingTop: 18,
    overflow: 'hidden',
    elevation: 26,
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
  popupTitle: {
    textAlign: 'center',
    fontSize: 19,
  },
  subtitle: {
    fontSize: 13,
    marginBottom: 12,
  },
  popupSubtitle: {
    textAlign: 'center',
  },
});
