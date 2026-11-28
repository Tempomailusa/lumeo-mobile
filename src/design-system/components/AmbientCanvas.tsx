import React from 'react';
import {StyleSheet, View, type ViewProps} from 'react-native';
import Svg, {Defs, RadialGradient, Rect, Stop} from 'react-native-svg';
import {useLumeoTheme} from '../ThemeProvider';

export const AmbientCanvas: React.FC<ViewProps> = ({children, style, ...rest}) => {
  const theme = useLumeoTheme();

  return (
    <View style={[{flex: 1, backgroundColor: theme.bg}, style]} {...rest}>
      <Svg
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%">
        <Defs>
          <RadialGradient id="g1" cx="105%" cy="48%" rx="65%" ry="45%">
            <Stop offset="0%" stopColor={theme.glow1} stopOpacity="1" />
            <Stop offset="100%" stopColor={theme.bg} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="g2" cx="-5%" cy="95%" rx="55%" ry="35%">
            <Stop offset="0%" stopColor={theme.glow2} stopOpacity="1" />
            <Stop offset="100%" stopColor={theme.bg} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#g1)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#g2)" />
      </Svg>
      {children}
    </View>
  );
};
