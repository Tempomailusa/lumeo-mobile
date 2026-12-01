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
        colors={[theme.glow1, 'transparent', theme.glow2]}
        locations={[0, 0.52, 1]}
        start={{x: 0.95, y: 0.08}}
        end={{x: 0.05, y: 0.96}}
        style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
      />
      {children}
    </View>
  );
};
