import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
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
import {GlassSurface} from '../../design-system/components/GlassSurface';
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

  // Add source dialog
  const [showAdd, setShowAdd] = useState(false);
  const [sourceInput, setSourceInput] = useState('');
  const [sourceToken, setSourceToken] = useState('');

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
    if (!sourceInput.trim()) return;
    setLoading(true);
    try {
      const {source, providers: list} = await extensionManager.addAndSyncSource(
        sourceInput,
        sourceToken,
      );
      setSources(extensionStorage.getSources());
      setSelectedAuthor(source.author);
      setProviders(list.filter(p => !(hideAdult && p.adult)));
      setShowAdd(false);
      setSourceInput('');
      setSourceToken('');
      showToast(`Added source: ${source.author}`);
    } catch (e: any) {
      showToast(e?.message || 'Invalid source or manifest not found');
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

  return (
    <AmbientCanvas>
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
          <Pressable
            onPress={onBack}
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: theme.glass,
              borderWidth: 1,
              borderColor: theme.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <ArrowLeft size={20} color={theme.text} />
          </Pressable>
          <Text style={{color: theme.text, fontSize: 24, fontWeight: '800'}}>
            Providers
          </Text>
        </View>

        <View style={{flexDirection: 'row', gap: 8}}>
          <Pressable
            onPress={() => selectedAuthor && void loadForSource(selectedAuthor, true)}
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: theme.glass,
              borderWidth: 1,
              borderColor: theme.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <RefreshCw size={18} color={theme.text} />
          </Pressable>
          <Pressable
            onPress={() => setShowAdd(true)}
            style={{
              height: 42,
              paddingHorizontal: 16,
              borderRadius: 21,
              backgroundColor: theme.amberEnd,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}>
            <Plus size={18} color={theme.amberInk} />
            <Text style={{color: theme.amberInk, fontWeight: '800', fontSize: 13.5}}>
              Add Source
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Sources pills */}
      {sources.length > 0 ? (
        <View style={{height: 46, marginBottom: 10}}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{paddingHorizontal: 18, gap: 8, alignItems: 'center'}}>
            {sources.map(s => {
              const active = s.author === selectedAuthor;
              return (
                <Pressable
                  key={s.author}
                  onPress={() => {
                    extensionStorage.setDefaultSource(s.author);
                    setSelectedAuthor(s.author);
                  }}
                  onLongPress={() => {
                    const remaining = extensionStorage.removeSource(s.author);
                    setSources(remaining);
                    setSelectedAuthor(remaining[0]?.author || '');
                    refreshActiveStore();
                    showToast(`Removed source ${s.author}`);
                  }}
                  style={{
                    height: 36,
                    paddingHorizontal: 16,
                    borderRadius: 18,
                    backgroundColor: active ? theme.amberEnd : theme.glass,
                    borderWidth: 1,
                    borderColor: active ? 'transparent' : theme.border,
                    justifyContent: 'center',
                  }}>
                  <Text
                    style={{
                      color: active ? theme.amberInk : theme.text,
                      fontWeight: '700',
                      fontSize: 13,
                    }}>
                    {s.author}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {loading && providers.length === 0 ? (
        <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
          <ActivityIndicator size="large" color={theme.amberEnd} />
        </View>
      ) : providers.length === 0 ? (
        <View style={{flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32}}>
          <Text style={{color: theme.text, fontSize: 22, fontWeight: '800', textAlign: 'center'}}>
            No Provider Source Yet
          </Text>
          <Text style={{color: theme.muted, fontSize: 14, textAlign: 'center', marginTop: 8, marginBottom: 20}}>
            Tap "+ Add Source" and type "lumeo" (or any GitHub username / repository URL) to fetch and install providers.
          </Text>
          <AmberButton label="Add Provider Source" onPress={() => setShowAdd(true)} />
        </View>
      ) : (
        <FlatList
          data={providers}
          keyExtractor={item => `${item.source.author}:${item.value}`}
          contentContainerStyle={{paddingHorizontal: 18, paddingBottom: 110, gap: 10}}
          renderItem={({item}) => {
            const busy = busyValue === item.value;
            const hasUpdate =
              item.installed &&
              item.installedVersion &&
              item.installedVersion !== item.version;

            return (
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
                  <Pressable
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
                  </Pressable>
                ) : null}

                {busy ? (
                  <ActivityIndicator size="small" color={theme.amberEnd} />
                ) : item.installed ? (
                  <View style={{flexDirection: 'row', gap: 6}}>
                    {hasUpdate ? (
                      <Pressable
                        onPress={() => void handleInstallOrUpdate(item)}
                        style={{
                          height: 38,
                          paddingHorizontal: 12,
                          borderRadius: 19,
                          backgroundColor: theme.amberEnd,
                          justifyContent: 'center',
                        }}>
                        <Text style={{color: theme.amberInk, fontWeight: '800', fontSize: 12}}>
                          Update
                        </Text>
                      </Pressable>
                    ) : (
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 19,
                          backgroundColor: 'rgba(52,211,153,0.18)',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        <Check size={17} color={theme.success} />
                      </View>
                    )}
                    <Pressable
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
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    disabled={item.disabled}
                    onPress={() => void handleInstallOrUpdate(item)}
                    style={{
                      height: 38,
                      paddingHorizontal: 14,
                      borderRadius: 19,
                      backgroundColor: theme.amberEnd,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      opacity: item.disabled ? 0.4 : 1,
                    }}>
                    <Download size={15} color={theme.amberInk} />
                    <Text style={{color: theme.amberInk, fontWeight: '800', fontSize: 12.5}}>
                      Install
                    </Text>
                  </Pressable>
                )}
              </GlassSurface>
            );
          }}
        />
      )}

      {/* Add Source Modal */}
      <Modal visible={showAdd} transparent animationType="fade" onRequestClose={() => setShowAdd(false)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 20}}>
          <GlassSurface strong radius={28} style={{backgroundColor: theme.sheet, padding: 20, gap: 14}}>
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
              <Text style={{color: theme.text, fontSize: 20, fontWeight: '800'}}>Add Provider Source</Text>
              <Pressable onPress={() => setShowAdd(false)}>
                <X size={20} color={theme.text} />
              </Pressable>
            </View>
            <Text style={{color: theme.muted, fontSize: 13}}>
              Type "lumeo" (or "lumeo-plugins") to fetch all official providers, or enter any GitHub username, repo URL, or manifest.json link.
            </Text>
            <View style={{flexDirection: 'row', gap: 8}}>
              {(['lumeo', 'lumeo-plugins'] as const).map(preset => (
                <Pressable
                  key={preset}
                  onPress={() => setSourceInput(preset)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 14,
                    backgroundColor: sourceInput.trim().toLowerCase() === preset ? theme.amberEnd : theme.glassStrong,
                    borderWidth: 1,
                    borderColor: theme.border,
                  }}>
                  <Text
                    style={{
                      color: sourceInput.trim().toLowerCase() === preset ? theme.amberInk : theme.text,
                      fontWeight: '700',
                      fontSize: 12.5,
                    }}>
                    {preset}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={sourceInput}
              onChangeText={setSourceInput}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="lumeo, username, or repository URL"
              placeholderTextColor={theme.muted}
              style={{
                height: 48,
                borderRadius: 16,
                paddingHorizontal: 14,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                color: theme.text,
                fontSize: 15.5,
              }}
            />
            <TextInput
              value={sourceToken}
              onChangeText={setSourceToken}
              autoCapitalize="none"
              secureTextEntry
              placeholder="Optional access token (private repos)"
              placeholderTextColor={theme.muted}
              style={{
                height: 44,
                borderRadius: 16,
                paddingHorizontal: 14,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                color: theme.text,
                fontSize: 14,
              }}
            />
            <AmberButton label={loading ? 'Fetching...' : 'Fetch & Add Source'} onPress={() => void handleAddSource()} />
          </GlassSurface>
        </View>
      </Modal>

      {/* Per-Provider Settings Modal */}
      <Modal
        visible={Boolean(settingsTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsTarget(null)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end'}}>
          <View
            style={{
              backgroundColor: theme.sheet,
              borderTopLeftRadius: 30,
              borderTopRightRadius: 30,
              padding: 20,
              maxHeight: '80%',
            }}>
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
                  Loading provider configuration...
                </Text>
              ) : (
                settingsFields.map(field => (
                  <View key={field.key} style={{gap: 6}}>
                    <Text style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>{field.label}</Text>
                    {field.description ? (
                      <Text style={{color: theme.muted, fontSize: 12}}>{field.description}</Text>
                    ) : null}
                    {field.type === 'toggle' ? (
                      <Switch
                        value={Boolean(settingsValues[field.key])}
                        onValueChange={v => {
                          if (settingsTarget) {
                            saveProviderField(settingsTarget.value, field.key, v);
                          }
                        }}
                      />
                    ) : field.type === 'text' || field.type === 'number' ? (
                      <TextInput
                        value={String(settingsValues[field.key] ?? '')}
                        onChangeText={t =>
                          settingsTarget &&
                          saveProviderField(
                            settingsTarget.value,
                            field.key,
                            field.type === 'number' ? Number(t) || 0 : t,
                          )
                        }
                        placeholder={'placeholder' in field ? field.placeholder : ''}
                        placeholderTextColor={theme.muted}
                        style={{
                          height: 44,
                          borderRadius: 14,
                          paddingHorizontal: 12,
                          backgroundColor: theme.glass,
                          borderWidth: 1,
                          borderColor: theme.border,
                          color: theme.text,
                        }}
                      />
                    ) : field.type === 'select' ? (
                      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                        {field.options.map(opt => {
                          const on = settingsValues[field.key] === opt.value;
                          return (
                            <Pressable
                              key={opt.value}
                              onPress={() =>
                                settingsTarget &&
                                saveProviderField(settingsTarget.value, field.key, opt.value)
                              }
                              style={{
                                paddingHorizontal: 12,
                                paddingVertical: 8,
                                borderRadius: 14,
                                backgroundColor: on ? theme.amberEnd : theme.glass,
                              }}>
                              <Text style={{color: on ? theme.amberInk : theme.text, fontWeight: '700', fontSize: 12.5}}>
                                {opt.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : field.type === 'button' ? (
                      <AmberButton
                        label={field.buttonLabel || field.label}
                        height={42}
                        onPress={async () => {
                          if (!settingsTarget) return;
                          const msg = await providerManager.runProviderSettingAction(
                            settingsTarget.value,
                            field.key,
                          );
                          if (msg) showToast(String(msg));
                        }}
                      />
                    ) : null}
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </AmbientCanvas>
  );
};
