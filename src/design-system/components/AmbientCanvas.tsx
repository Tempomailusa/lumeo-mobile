import React from 'react';
import {View, type ViewProps} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useLumeoTheme} from '../ThemeProvider';

export const AmbientCanvas: React.FC<ViewProps> = ({children, style, ...rest}) => {
  const theme = useLumeoTheme();

  return (
    <View style={[{flex: 1, backgroundColor: theme.bg}, style]} {...rest}>
      <LinearGradient
        pointerEvents="none"
        colors={[theme.glow1, 'transparent']}
        start={{x: 1, y: 0.15}}
        end={{x: 0.15, y: 0.65}}
        style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
      />
      <LinearGradient
        pointerEvents="none"
        colors={['transparent', theme.glow2]}
        start={{x: 0.65, y: 0.45}}
        end={{x: 0, y: 1}}
        style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
      />
      {children}
    </View>
  );
};
