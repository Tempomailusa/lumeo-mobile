import React from 'react';
import {ScrollView, Text, View} from 'react-native';
import {useLumeoTheme} from '../ThemeProvider';
import {AnimatedPressable} from './AnimatedPressable';
import {GlassSheet} from './GlassSheet';
import {GlassSurface} from './GlassSurface';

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
    <GlassSheet visible={visible} onClose={onClose} title={title} subtitle={subtitle}>
      <ScrollView style={{maxHeight: 380}} showsVerticalScrollIndicator={false}>
        <GlassSurface radius={24} style={{overflow: 'hidden'}}>
          {options.map((opt, idx) => {
            const active = opt.value === selectedValue;
            return (
              <React.Fragment key={String(opt.value)}>
                {idx > 0 ? (
                  <View style={{height: 1, backgroundColor: theme.border, marginLeft: 50}} />
                ) : null}
                <AnimatedPressable
                  scaleTo={0.98}
                  onPress={() => {
                    onSelect(opt.value);
                    onClose();
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: 16,
                    paddingVertical: 14,
                    gap: 14,
                  }}>
                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      borderWidth: active ? 6 : 2,
                      borderColor: active ? theme.amberEnd : theme.muted,
                    }}
                  />
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>
                      {opt.label}
                    </Text>
                    {opt.description ? (
                      <Text style={{color: theme.muted, fontSize: 12, marginTop: 2}}>
                        {opt.description}
                      </Text>
                    ) : null}
                  </View>
                </AnimatedPressable>
              </React.Fragment>
            );
          })}
        </GlassSurface>
      </ScrollView>
    </GlassSheet>
  );
}
