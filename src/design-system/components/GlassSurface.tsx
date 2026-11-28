import React from 'react';
import {View, type ViewProps} from 'react-native';
import {useLumeoTheme} from '../ThemeProvider';

interface GlassSurfaceProps extends ViewProps {
  strong?: boolean;
  radius?: number;
}

export const GlassSurface: React.FC<GlassSurfaceProps> = ({
  strong = false,
  radius = 24,
  style,
  children,
  ...rest
}) => {
  const theme = useLumeoTheme();

  return (
    <View
      style={[
        {
          backgroundColor: strong ? theme.glassStrong : theme.glass,
          borderColor: theme.border,
          borderTopColor: theme.topHighlight,
          borderWidth: 1,
          borderRadius: radius,
        },
        style,
      ]}
      {...rest}>
      {children}
    </View>
  );
};
