import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {FadeIn, FadeInDown, ZoomIn} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Check,
  Download,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  X,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AmberButton} from '../../design-system/components/AmberButton';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {GlassToggle} from '../../design-system/components/GlassToggle';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {extensionManager} from '../../engine/providers/extensionManager';
import {extensionStorage} from '../../engine/providers/extensionStorage';
import {providerManager} from '../../engine/providers/providerManager';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {providerKvStorage} from '../../engine/storage/mmkv';
import {settingsStorage} from '../../engine/storage/settingsStore';
import type {
  ProviderExtension,
  ProviderSource,
  SettingsField,
} from '../../engine/providers/types';

export const ProviderManagerScreen: React.FC<{onBack: () => void}> = ({onBack}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const refreshActiveStore = useProviderStore(s => s.refresh);
  const hideAdult = settingsStorage.isHideAdultProviders();

  const [sources, setSources] = useState<ProviderSource[]>(() =>
    extensionStorage.getSources(),
  );
  const [selectedAuthor, setSelectedAuthor] = useState<string>(
    () => extensionStorage.getDefaultSource()?.author || '',
  );
  const [providers, setProviders] = useState<ProviderExtension[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyValue, setBusyValue] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | 'installed'>('all');

  // Single-field Add Source modal
  const [showAdd, setShowAdd] = useState(false);
  const [sourceInput, setSourceInput] = useState('');

  // Per-provider settings modal
  const [settingsTarget, setSettingsTarget] = useState<ProviderExtension | null>(null);
  const [settingsFields, setSettingsFields] = useState<SettingsField[]>([]);
  const [settingsValues, setSettingsValues] = useState<Record<string, any>>({});

  const loadForSource = useCallback(
    async (author: string, force = false) => {
      const src = extensionStorage.getSources().find(s => s.author === author);
      if (!src) {
        setProviders([]);
        return;
      }
      setLoading(true);
      try {
        const list = await extensionManager.fetchManifest(src, force);
        setProviders(list.filter(p => !(hideAdult && p.adult)));
      } catch (e: any) {
        showToast(e?.message || 'Failed to load manifest');
      } finally {
        setLoading(false);
      }
    },
    [hideAdult],
  );

  useEffect(() => {
    if (selectedAuthor) void loadForSource(selectedAuthor, false);
  }, [selectedAuthor, loadForSource]);

  const handleAddSource = async () => {
    const clean = sourceInput.trim();
    if (!clean) return;
    setLoading(true);
    try {
      const {source, providers: list} = await extensionManager.addAndSyncSource(clean);
      setSources(extensionStorage.getSources());
      setSelectedAuthor(source.author);
      setProviders(list.filter(p => !(hideAdult && p.adult)));
      setTab('all');
      setShowAdd(false);
      setSourceInput('');
      showToast(`Added: ${source.author}`);
    } catch (e: any) {
      showToast(e?.message || 'Source not found');
    } finally {
      setLoading(false);
    }
  };

  const handleInstallOrUpdate = async (item: ProviderExtension) => {
    setBusyValue(item.value);
    try {
      await extensionManager.installProvider(item);
      refreshActiveStore();
      await loadForSource(item.source.author, false);
      showToast(`Installed ${item.display_name} v${item.version}`);
    } catch (e: any) {
      showToast(e?.message || `Failed to install ${item.display_name}`);
    } finally {
      setBusyValue(null);
    }
  };

  const handleUninstall = async (item: ProviderExtension) => {
    extensionManager.uninstallProvider(item.value, item.source.author);
    refreshActiveStore();
    await loadForSource(item.source.author, false);
    showToast(`Removed ${item.display_name}`);
  };

  const openProviderSettings = async (item: ProviderExtension) => {
    setSettingsTarget(item);
    setSettingsFields([]);
    try {
      const fields = await providerManager.getProviderSettings(item.value);
      const vals: Record<string, any> = {};
      for (const f of fields) {
        const raw = providerKvStorage.getString(`${item.value}:${f.key}`);
        if (raw !== undefined) {
          try {
            vals[f.key] = JSON.parse(raw);
          } catch {
            vals[f.key] = raw;
          }
        } else if ('defaultValue' in f) {
          vals[f.key] = f.defaultValue;
        }
      }
      setSettingsValues(vals);
      setSettingsFields(fields);
    } catch (e: any) {
      showToast(e?.message || 'Could not load provider settings');
    }
  };

  const saveProviderField = (providerValue: string, key: string, value: any) => {
    setSettingsValues(prev => ({...prev, [key]: value}));
    providerKvStorage.setString(`${providerValue}:${key}`, JSON.stringify(value));
  };

  const visibleList = useMemo(
    () => (tab === 'installed' ? providers.filter(p => p.installed) : providers),
    [providers, tab],
  );

  return (
    <AmbientCanvas>
      {/* Top Bar */}
      <View
        style={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 18,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 14,
        }}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
          <AnimatedPressable
            onPress={onBack}
            scaleTo={0.92}
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: theme.glass,
              borderWidth: 1,
              borderColor: theme.border,
              borderTopColor: theme.topHighlight,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <ArrowLeft size={19} color={theme.text} />
          </AnimatedPressable>
          <Text style={{color: theme.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.5}}>
            Providers
          </Text>
        </View>

        <View style={{flexDirection: 'row', gap: 8}}>
          <AnimatedPressable
            onPress={() => selectedAuthor && void loadForSource(selectedAuthor, true)}
            scaleTo={0.92}
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: theme.glass,
              borderWidth: 1,
              borderColor: theme.border,
              borderTopColor: theme.topHighlight,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <RefreshCw size={18} color={theme.text} />
          </AnimatedPressable>
          <AnimatedPressable
            onPress={() => setShowAdd(true)}
            scaleTo={0.94}
            style={{
              height: 42,
              paddingHorizontal: 16,
              borderRadius: 21,
              backgroundColor: theme.navActiveBg,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}>
            <Plus size={17} color={theme.navActiveText} strokeWidth={2.5} />
            <Text style={{color: theme.navActiveText, fontWeight: '800', fontSize: 13.5}}>
              Add
            </Text>
          </AnimatedPressable>
        </View>
      </View>

      {/* Sources pills */}
      {sources.length > 0 ? (
        <View style={{height: 44, marginBottom: 10}}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{paddingHorizontal: 18, gap: 8, alignItems: 'center'}}>
            {sources.map(s => {
              const active = s.author === selectedAuthor;
              return (
                <AnimatedPressable
                  key={s.author}
                  scaleTo={0.95}
                  onPress={() => {
                    extensionStorage.setDefaultSource(s.author);
                    setSelectedAuthor(s.author);
                  }}
                  onLongPress={() => {
                    const remaining = extensionStorage.removeSource(s.author);
                    setSources(remaining);
                    setSelectedAuthor(remaining[0]?.author || '');
                    refreshActiveStore();
                    showToast(`Removed ${s.author}`);
                  }}
                  style={{
                    height: 36,
                    paddingHorizontal: 16,
                    borderRadius: 18,
                    backgroundColor: active ? theme.navActiveBg : theme.glass,
                    borderWidth: 1,
                    borderColor: active ? 'transparent' : theme.border,
                    justifyContent: 'center',
                  }}>
                  <Text
                    style={{
                      color: active ? theme.navActiveText : theme.text,
                      fontWeight: '700',
                      fontSize: 13,
                    }}>
                    {s.author}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Installed / Available Segmented Toggle */}
      {providers.length > 0 ? (
        <View style={{paddingHorizontal: 18, marginBottom: 12}}>
          <GlassSurface radius={22} style={{flexDirection: 'row', padding: 4, gap: 4}}>
            {[
              {id: 'all' as const, label: `Available (${providers.length})`},
              {
                id: 'installed' as const,
                label: `Installed (${providers.filter(p => p.installed).length})`,
              },
            ].map(item => {
              const on = tab === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setTab(item.id)}
                  style={{
                    flex: 1,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: on ? theme.navActiveBg : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text
                    style={{
                      color: on ? theme.navActiveText : theme.muted,
                      fontWeight: '700',
                      fontSize: 13,
                    }}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </GlassSurface>
        </View>
      ) : null}

      {loading && providers.length === 0 ? (
        <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      ) : visibleList.length === 0 ? (
        <View style={{flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32}}>
          <Text style={{color: theme.text, fontSize: 22, fontWeight: '800', textAlign: 'center', letterSpacing: -0.4}}>
            {sources.length === 0 ? 'No Provider Source' : 'Nothing Installed'}
          </Text>
          <Text style={{color: theme.muted, fontSize: 14, textAlign: 'center', marginTop: 8, marginBottom: 22, lineHeight: 20}}>
            {sources.length === 0
              ? 'Tap Add and type "lumeo" to fetch all providers.'
              : 'Switch to Available to install extensions from this source.'}
          </Text>
          {sources.length === 0 ? (
            <AmberButton label="Add Provider" onPress={() => setShowAdd(true)} />
          ) : null}
        </View>
      ) : (
        <FlatList
          data={visibleList}
          keyExtractor={item => `${item.source.author}:${item.value}`}
          contentContainerStyle={{paddingHorizontal: 18, paddingBottom: 110, gap: 10}}
          renderItem={({item, index}) => {
            const busy = busyValue === item.value;
            const hasUpdate =
              item.installed &&
              item.installedVersion &&
              item.installedVersion !== item.version;

            return (
              <Animated.View entering={index < 10 ? FadeInDown.delay(index * 30).duration(280) : undefined}>
                <GlassSurface
                  radius={22}
                  style={{
                    padding: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                  }}>
                  {item.icon ? (
                    <Image
                      source={{uri: item.icon}}
                      style={{width: 44, height: 44, borderRadius: 12, backgroundColor: theme.glassStrong}}
                    />
                  ) : (
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        backgroundColor: theme.glassStrong,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Text style={{color: theme.text, fontWeight: '800', fontSize: 16}}>
                        {item.display_name.slice(0, 1)}
                      </Text>
                    </View>
                  )}

                  <View style={{flex: 1}}>
                    <Text numberOfLines={1} style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>
                      {item.display_name}
                    </Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>
                      v{item.version} · {item.type || 'global'}
                      {item.disabled ? ' · Disabled' : ''}
                    </Text>
                  </View>

                  {item.installed && item.hasSettings ? (
                    <AnimatedPressable
                      scaleTo={0.92}
                      onPress={() => void openProviderSettings(item)}
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 19,
                        backgroundColor: theme.glassStrong,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Settings size={17} color={theme.text} />
                    </AnimatedPressable>
                  ) : null}

                  {busy ? (
                    <ActivityIndicator size="small" color={theme.text} />
                  ) : item.installed ? (
                    <View style={{flexDirection: 'row', gap: 6}}>
                      {hasUpdate ? (
                        <AnimatedPressable
                          scaleTo={0.93}
                          onPress={() => void handleInstallOrUpdate(item)}
                          style={{
                            height: 38,
                            paddingHorizontal: 14,
                            borderRadius: 19,
                            backgroundColor: theme.navActiveBg,
                            justifyContent: 'center',
                          }}>
                          <Text style={{color: theme.navActiveText, fontWeight: '800', fontSize: 12.5}}>
                            Update
                          </Text>
                        </AnimatedPressable>
                      ) : (
                        <View
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: 19,
                            backgroundColor: 'rgba(52,211,153,0.16)',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                          <Check size={17} color={theme.success} />
                        </View>
                      )}
                      <AnimatedPressable
                        scaleTo={0.92}
                        onPress={() => void handleUninstall(item)}
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 19,
                          backgroundColor: theme.glassStrong,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        <Trash2 size={16} color={theme.danger} />
                      </AnimatedPressable>
                    </View>
                  ) : (
                    <AnimatedPressable
                      disabled={item.disabled}
                      scaleTo={0.93}
                      onPress={() => void handleInstallOrUpdate(item)}
                      style={{
                        height: 38,
                        paddingHorizontal: 14,
                        borderRadius: 19,
                        backgroundColor: theme.navActiveBg,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        opacity: item.disabled ? 0.35 : 1,
                      }}>
                      <Download size={14} color={theme.navActiveText} />
                      <Text style={{color: theme.navActiveText, fontWeight: '800', fontSize: 12.5}}>
                        Install
                      </Text>
                    </AnimatedPressable>
                  )}
                </GlassSurface>
              </Animated.View>
            );
          }}
        />
      )}

      {/* Minimal 1-Field + 1-Button Add Provider Modal */}
      <Modal
        visible={showAdd}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => setShowAdd(false)}>
        <Animated.View
          entering={FadeIn.duration(180)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.72)',
            justifyContent: 'center',
            padding: 22,
          }}>
          <Animated.View entering={ZoomIn.springify().damping(20).stiffness(260)}>
            <GlassSurface strong radius={28} style={{backgroundColor: theme.sheet, padding: 22, gap: 16}}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Text style={{color: theme.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4}}>
                  Add Provider
                </Text>
                <Pressable hitSlop={8} onPress={() => setShowAdd(false)}>
                  <X size={20} color={theme.text} />
                </Pressable>
              </View>

              <TextInput
                value={sourceInput}
                onChangeText={setSourceInput}
                autoFocus
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={() => void handleAddSource()}
                placeholder="Enter name (e.g. lumeo)"
                placeholderTextColor={theme.muted}
                style={{
                  height: 50,
                  borderRadius: 18,
                  paddingHorizontal: 16,
                  backgroundColor: theme.glass,
                  borderWidth: 1,
                  borderColor: theme.border,
                  color: theme.text,
                  fontSize: 16,
                  fontWeight: '600',
                }}
              />

              <AmberButton
                label={loading ? 'Adding...' : 'Add Provider'}
                disabled={loading || !sourceInput.trim()}
                onPress={() => void handleAddSource()}
              />
            </GlassSurface>
          </Animated.View>
        </Animated.View>
      </Modal>

      {/* Per-Provider Settings Modal */}
      <Modal
        visible={Boolean(settingsTarget)}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setSettingsTarget(null)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end'}}>
          <View
            style={{
              backgroundColor: theme.sheet,
              borderTopLeftRadius: 30,
              borderTopRightRadius: 30,
              borderTopWidth: 1,
              borderColor: theme.topHighlight,
              padding: 20,
              maxHeight: '80%',
            }}>
            <View style={{width: 44, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 14}} />
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14}}>
              <Text style={{color: theme.text, fontSize: 20, fontWeight: '800'}}>
                {settingsTarget?.display_name} Settings
              </Text>
              <Pressable onPress={() => setSettingsTarget(null)}>
                <X size={20} color={theme.text} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{gap: 14, paddingBottom: 24}}>
              {settingsFields.length === 0 ? (
                <Text style={{color: theme.muted, fontSize: 14}}>
                  No configurable settings exposed by this provider.
                </Text>
              ) : (
                settingsFields.map(field => {
                  const val = settingsValues[field.key];
                  if (field.type === 'toggle') {
                    return (
                      <GlassSurface key={field.key} radius={18} style={{padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                        <View style={{flex: 1, paddingRight: 10}}>
                          <Text style={{color: theme.text, fontWeight: '700'}}>{field.label}</Text>
                          {field.description ? (
                            <Text style={{color: theme.muted, fontSize: 12}}>{field.description}</Text>
                          ) : null}
                        </View>
                        <GlassToggle
                          value={Boolean(val)}
                          onValueChange={v => saveProviderField(settingsTarget!.value, field.key, v)}
                        />
                      </GlassSurface>
                    );
                  }
                  if (field.type === 'select') {
                    return (
                      <GlassSurface key={field.key} radius={18} style={{padding: 14, gap: 10}}>
                        <Text style={{color: theme.text, fontWeight: '700'}}>{field.label}</Text>
                        <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                          {field.options.map(opt => {
                            const selected = val === opt.value;
                            return (
                              <Pressable
                                key={opt.value}
                                onPress={() => saveProviderField(settingsTarget!.value, field.key, opt.value)}
                                style={{
                                  paddingHorizontal: 12,
                                  paddingVertical: 8,
                                  borderRadius: 14,
                                  backgroundColor: selected ? theme.navActiveBg : theme.glassStrong,
                                }}>
                                <Text style={{color: selected ? theme.navActiveText : theme.text, fontWeight: '700', fontSize: 12.5}}>
                                  {opt.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </GlassSurface>
                    );
                  }
                  if (field.type === 'text') {
                    return (
                      <GlassSurface key={field.key} radius={18} style={{padding: 14, gap: 8}}>
                        <Text style={{color: theme.text, fontWeight: '700'}}>{field.label}</Text>
                        <TextInput
                          value={String(val || '')}
                          onChangeText={t => saveProviderField(settingsTarget!.value, field.key, t)}
                          placeholder={field.placeholder || ''}
                          placeholderTextColor={theme.muted}
                          style={{
                            height: 44,
                            borderRadius: 12,
                            paddingHorizontal: 12,
                            backgroundColor: theme.glassStrong,
                            color: theme.text,
                            fontSize: 15,
                          }}
                        />
                      </GlassSurface>
                    );
                  }
                  if (field.type === 'multiselect') {
                    const selectedList = Array.isArray(val) ? val : [];
                    return (
                      <GlassSurface key={field.key} radius={18} style={{padding: 14, gap: 10}}>
                        <Text style={{color: theme.text, fontWeight: '700'}}>{field.label}</Text>
                        <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                          {field.options.map(opt => {
                            const selected = selectedList.includes(opt.value);
                            return (
                              <Pressable
                                key={opt.value}
                                onPress={() => {
                                  const next = selected
                                    ? selectedList.filter((x: string) => x !== opt.value)
                                    : [...selectedList, opt.value];
                                  saveProviderField(settingsTarget!.value, field.key, next);
                                }}
                                style={{
                                  paddingHorizontal: 12,
                                  paddingVertical: 8,
                                  borderRadius: 14,
                                  backgroundColor: selected ? theme.navActiveBg : theme.glassStrong,
                                }}>
                                <Text style={{color: selected ? theme.navActiveText : theme.text, fontWeight: '700', fontSize: 12.5}}>
                                  {opt.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </GlassSurface>
                    );
                  }
                  if (field.type === 'number') {
                    return (
                      <GlassSurface key={field.key} radius={18} style={{padding: 14, gap: 8}}>
                        <Text style={{color: theme.text, fontWeight: '700'}}>{field.label}</Text>
                        <TextInput
                          value={val !== undefined ? String(val) : ''}
                          keyboardType="numeric"
                          onChangeText={t => {
                            const parsed = Number(t);
                            saveProviderField(
                              settingsTarget!.value,
                              field.key,
                              Number.isFinite(parsed) ? parsed : 0,
                            );
                          }}
                          style={{
                            height: 44,
                            borderRadius: 12,
                            paddingHorizontal: 12,
                            backgroundColor: theme.glassStrong,
                            color: theme.text,
                            fontSize: 15,
                          }}
                        />
                      </GlassSurface>
                    );
                  }
                  if (field.type === 'button') {
                    return (
                      <AmberButton
                        key={field.key}
                        label={field.buttonLabel || field.label}
                        onPress={() => {
                          void providerManager.runProviderSettingAction(settingsTarget!.value, field.key);
                          showToast(`Ran ${field.label}`);
                        }}
                      />
                    );
                  }
                  return null;
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </AmbientCanvas>
  );
};
