import React from 'react';
import {
  Platform,
  requireNativeComponent,
  type StyleProp,
  type ViewStyle,
  UIManager,
  View,
} from 'react-native';

export interface NativeLiquidGlassProps {
  cornerRadius?: number;
  blurRadius?: number;
  refractionHeight?: number;
  refractionAmount?: number;
  dispersion?: boolean;
  darkMode?: boolean;
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
  style?: StyleProp<ViewStyle>;
}

const COMPONENT_NAME = 'KyantLiquidGlassView';

let CachedNativeView: React.ComponentType<NativeLiquidGlassProps> | null = null;
let checkedAvailability = false;

function getNativeLiquidGlassView(): React.ComponentType<NativeLiquidGlassProps> | null {
  if (Platform.OS !== 'android') return null;
  if (!checkedAvailability) {
    checkedAvailability = true;
    try {
      const hasConfig = Boolean(UIManager.getViewManagerConfig?.(COMPONENT_NAME));
      if (hasConfig) {
        CachedNativeView = requireNativeComponent<NativeLiquidGlassProps>(COMPONENT_NAME);
      }
    } catch {
      CachedNativeView = null;
    }
  }
  return CachedNativeView;
}

export const NativeLiquidGlassView: React.FC<NativeLiquidGlassProps> = props => {
  const NativeComp = getNativeLiquidGlassView();
  if (!NativeComp) {
    return <View pointerEvents={props.pointerEvents || 'none'} style={props.style} />;
  }
  return <NativeComp {...props} />;
};
