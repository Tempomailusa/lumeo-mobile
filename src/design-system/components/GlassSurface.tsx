import React from 'react';
import {StyleSheet, View, type ViewProps} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useLumeoTheme} from '../ThemeProvider';

interface GlassSurfaceProps extends ViewProps {
  strong?: boolean;
  radius?: number;
  refraction?: boolean;
}

export const GlassSurface: React.FC<GlassSurfaceProps> = ({
  strong = false,
  radius = 24,
  refraction = false,
  style,
  children,
  ...rest
}) => {
  const theme = useLumeoTheme();
  const isDark = theme.mode === 'dark';

  return (
    <View
      style={[
        {
          backgroundColor: strong ? theme.glassStrong : theme.glass,
          borderColor: theme.border,
          borderTopColor: theme.topHighlight,
          borderWidth: 1,
          borderRadius: radius,
          overflow: 'hidden',
        },
        style,
      ]}
      {...rest}>
      {(strong || refraction) ? (
        <LinearGradient
          pointerEvents="none"
          colors={
            isDark
              ? ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0.07)']
              : ['rgba(255,255,255,0.82)', 'rgba(255,255,255,0.28)', 'rgba(255,255,255,0.52)']
          }
          start={{x: 0.05, y: 0}}
          end={{x: 0.95, y: 1}}
          style={[StyleSheet.absoluteFill, {borderRadius: radius}]}
        />
      ) : null}
      {children}
    </View>
  );
};
