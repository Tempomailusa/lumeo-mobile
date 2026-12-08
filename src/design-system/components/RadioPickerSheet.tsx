import React from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {Check} from 'lucide-react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {useLumeoTheme} from '../ThemeProvider';
import {GlassSheet} from './GlassSheet';

export interface RadioOption<T extends string | number> {
  label: string;
  value: T;
  description?: string;
}

interface RadioPickerSheetProps<T extends string | number> {
  visible: boolean;
  title: string;
  subtitle?: string;
  options: RadioOption<T>[];
  selectedValue: T;
  onSelect: (value: T) => void;
  onClose: () => void;
}

export function RadioPickerSheet<T extends string | number>({
  visible,
  title,
  subtitle,
  options,
  selectedValue,
  onSelect,
  onClose,
}: RadioPickerSheetProps<T>) {
  const theme = useLumeoTheme();

  return (
    <GlassSheet visible={visible} onClose={onClose} title={title} subtitle={subtitle} variant="popup">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}>
        {options.map((opt, idx) => {
          const active = opt.value === selectedValue;
          return (
            <React.Fragment key={String(opt.value)}>
              {idx > 0 ? (
                <View style={[styles.divider, {backgroundColor: theme.border}]} />
              ) : null}
              <Pressable
                android_ripple={{color: 'rgba(255,255,255,0.10)'}}
                onPress={() => {
                  if (settingsStorage.isHapticEnabled()) {
                    ReactNativeHapticFeedback.trigger('selection', {
                      enableVibrateFallback: true,
                      ignoreAndroidSystemSettings: false,
                    });
                  }
                  onSelect(opt.value);
                  onClose();
                }}
                style={[
                  styles.row,
                  active && {backgroundColor: theme.glassStrong},
                ]}>
                <View
                  style={[
                    styles.radioDot,
                    {
                      borderWidth: active ? 6 : 2,
                      borderColor: active ? theme.amberEnd : theme.muted,
                    },
                  ]}
                />
                <View style={styles.textWrap}>
                  <Text
                    style={[
                      styles.label,
                      {color: theme.text, fontWeight: active ? '800' : '600'},
                    ]}>
                    {opt.label}
                  </Text>
                  {opt.description ? (
                    <Text style={[styles.desc, {color: theme.muted}]}>
                      {opt.description}
                    </Text>
                  ) : null}
                </View>
                {active ? <Check size={17} color={theme.amberEnd} strokeWidth={2.5} /> : null}
              </Pressable>
            </React.Fragment>
          );
        })}
      </ScrollView>
    </GlassSheet>
  );
}

const styles = StyleSheet.create({
  scroll: {
    maxHeight: 400,
    marginTop: 4,
  },
  scrollContent: {
    borderRadius: 20,
    overflow: 'hidden',
    paddingBottom: 0,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 48,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 16,
    gap: 14,
  },
  radioDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  textWrap: {
    flex: 1,
  },
  label: {
    fontSize: 15,
  },
  desc: {
    fontSize: 12,
    marginTop: 2,
  },
});
