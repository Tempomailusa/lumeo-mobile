import React from 'react';
import {Text, View} from 'react-native';
import {create} from 'zustand';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useLumeoTheme} from '../ThemeProvider';

interface ToastStore {
  message: string | null;
  show: (message: string) => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;

export const useToastStore = create<ToastStore>(set => ({
  message: null,
  show: message => {
    if (timer) clearTimeout(timer);
    set({message});
    timer = setTimeout(() => set({message: null}), 2000);
  },
}));

export const showToast = (message: string) => useToastStore.getState().show(message);

export const ToastHost: React.FC = () => {
  const message = useToastStore(s => s.message);
  const insets = useSafeAreaInsets();
  const theme = useLumeoTheme();

  if (!message) return null;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 20,
        right: 20,
        bottom: insets.bottom + 98,
        alignItems: 'center',
        zIndex: 999,
      }}>
      <View
        style={{
          backgroundColor: theme.mode === 'dark' ? '#FFFFFF' : '#16161C',
          paddingHorizontal: 18,
          paddingVertical: 11,
          borderRadius: 22,
          shadowColor: '#000',
          shadowOpacity: 0.35,
          shadowRadius: 14,
          elevation: 10,
        }}>
        <Text
          numberOfLines={2}
          style={{
            color: theme.mode === 'dark' ? '#111111' : '#FFFFFF',
            fontSize: 13.5,
            fontWeight: '700',
            textAlign: 'center',
          }}>
          {message}
        </Text>
      </View>
    </View>
  );
};
