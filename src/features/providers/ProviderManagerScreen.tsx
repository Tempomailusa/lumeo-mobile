import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {Easing, FadeIn} from 'react-native-reanimated';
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
import {appAnalytics} from '../../engine/analytics/appAnalytics';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useT} from '../../engine/i18n/i18nStore';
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

const providerKey = (author: string | undefined, value: string) =>
  `${author || ''}:${value}`;

export const ProviderManagerScreen: React.FC<{onBack: () => void}> = ({onBack}) => {
  const theme = useLumeoTheme();
  const {t} = useT();
  const insets = useSafeAreaInsets();

  const installedProviders = useProviderStore(s => s.installed);
  const activeValue = useProviderStore(s => s.activeValue);
  const setActiveProvider = useProviderStore(s => s.setActive);
  const refreshActiveStore = useProviderStore(s => s.refresh);
  const hideAdult = settingsStorage.isHideAdultProviders();

  const [sources, setSources] = useState<ProviderSource[]>(() =>
    extensionStorage.getSources(),
  );
  const [selectedAuthor, setSelectedAuthor] = useState<string>(
    () => extensionStorage.getDefaultSource()?.author || '',
  );
  const [manifestProviders, setManifestProviders] = useState<ProviderExtension[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [tab, setTab] = useState<'available' | 'installed'>('available');

  // Single-field Add Source modal
  const [showAdd, setShowAdd] = useState(false);
  const [sourceInput, setSourceInput] = useState('');

  // Per-provider settings modal
  const [settingsTarget, setSettingsTarget] = useState<ProviderExtension | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsFields, setSettingsFields] = useState<SettingsField[]>([]);
  const [settingsValues, setSettingsValues] = useState<Record<string, any>>({});

  // Live reactive map of installed providers (never overwritten by stale manifest cache)
  const installedByKey = useMemo(() => {
    const map = new Map<string, ProviderExtension>();
    for (const p of installedProviders) {
      map.set(providerKey(p.source?.author, p.value), p);
    }
    return map;
  }, [installedProviders]);

  const loadForSource = useCallback(
    async (author: string, force = false) => {
      const src = extensionStorage.getSources().find(s => s.author === author);
      if (!src) {
        setManifestProviders([]);
        return;
      }
      setLoading(true);
      try {
        const list = await extensionManager.fetchManifest(src, force);
        // Active providers only (!p.disabled)
        setManifestProviders(list.filter(p => !p.disabled && !(hideAdult && p.adult)));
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
      const activeList = list.filter(p => !p.disabled && !(hideAdult && p.adult));
      setManifestProviders(activeList);
      setTab('available');
      setShowAdd(false);
      setSourceInput('');
      showToast(`Added ${source.author} (${activeList.length} active)`);
    } catch (e: any) {
      showToast(e?.message || 'Source not found');
    } finally {
      setLoading(false);
    }
  };

  const handleInstallOrUpdate = useCallback(
    async (item: ProviderExtension) => {
      const k = providerKey(item.source?.author, item.value);
      if (busyKey === k) return;
      setBusyKey(k);
      try {
        await extensionManager.installProvider(item);
        refreshActiveStore();
        appAnalytics.track('provider_install', {
          provider: item.value,
          repo: item.source?.author || 'custom',
        });
        showToast(`${item.display_name} installed`);
      } catch (e: any) {
        showToast(e?.message || `Failed to install ${item.display_name}`);
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, refreshActiveStore],
  );

  const handleUninstall = useCallback(
    (item: ProviderExtension) => {
      extensionManager.uninstallProvider(item.value, item.source?.author);
      refreshActiveStore();
      showToast(`Removed ${item.display_name}`);
    },
    [refreshActiveStore],
  );

  const openProviderSettings = useCallback(async (item: ProviderExtension) => {
    setSettingsTarget(item);
    setSettingsLoading(true);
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
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  const saveProviderField = (providerValue: string, key: string, value: any) => {
    setSettingsValues(prev => ({...prev, [key]: value}));
    providerKvStorage.setString(`${providerValue}:${key}`, JSON.stringify(value));
  };

  // Active uninstalled providers -> Available tab
  const availableList = useMemo(
    () =>
      manifestProviders.filter(
        p => !p.disabled && !installedByKey.has(providerKey(p.source?.author, p.value)),
      ),
    [manifestProviders, installedByKey],
  );

  // Installed providers enriched with latest remote metadata (description, highlights, version update)
  const installedList = useMemo(() => {
    const manifestByKey = new Map(
      manifestProviders.map(m => [providerKey(m.source?.author, m.value), m]),
    );
    return installedProviders
      .filter(p => !(hideAdult && p.adult))
      .map(inst => {
        const remote = manifestByKey.get(providerKey(inst.source?.author, inst.value));
        return {
          ...inst,
          description: remote?.description || inst.description,
          highlights: remote?.highlights || inst.highlights,
          hasSettings: Boolean(remote?.hasSettings ?? inst.hasSettings),
          installed: true,
          installedVersion: inst.version,
          version: remote?.version || inst.version,
        };
      });
  }, [installedProviders, manifestProviders, hideAdult]);

  const visibleList = tab === 'installed' ? installedList : availableList;

  const renderItem = useCallback(
    ({item}: {item: ProviderExtension}) => {
      const key = providerKey(item.source?.author, item.value);
      const busy = busyKey === key;
      const isInstalled = installedByKey.has(key);
      const isActive = isInstalled && activeValue === item.value;
      const hasUpdate =
        isInstalled &&
        Boolean(item.installedVersion && item.version && item.installedVersion !== item.version);
      const canConfigure = isInstalled && Boolean(item.hasSettings);

      return (
        <GlassSurface
          radius={24}
          style={{
            padding: 16,
            gap: 12,
            borderColor: isActive ? theme.amberEnd : theme.border,
            borderWidth: isActive ? 1.5 : 1,
          }}>
          {/* Top row: Larger Icon + Title + Version + Description */}
          <Pressable
            onPress={() => {
              if (isInstalled) {
                setActiveProvider(item.value);
                showToast(`Active source: ${item.display_name}`);
              }
            }}
            style={{flexDirection: 'row', alignItems: 'flex-start', gap: 14}}>
            {item.icon ? (
              <Image
                source={{uri: item.icon}}
                resizeMethod="resize"
                fadeDuration={0}
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  backgroundColor: theme.glassStrong,
                }}
              />
            ) : (
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  backgroundColor: theme.glassStrong,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{color: theme.text, fontWeight: '800', fontSize: 20}}>
                  {item.display_name.slice(0, 1)}
                </Text>
              </View>
            )}

            <View style={{flex: 1, gap: 4}}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap'}}>
                <Text numberOfLines={1} style={{color: theme.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.3}}>
                  {item.display_name}
                </Text>
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: 8,
                    backgroundColor: theme.glassStrong,
                  }}>
                  <Text style={{color: theme.muted, fontSize: 11, fontWeight: '700'}}>
                    v{item.version}
                  </Text>
                </View>
                {isActive ? (
                  <View
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                      borderRadius: 8,
                      backgroundColor: theme.navActiveBg,
                    }}>
                    <Text style={{color: theme.navActiveText, fontSize: 10.5, fontWeight: '800'}}>
                      ACTIVE
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text numberOfLines={2} style={{color: theme.muted, fontSize: 13, lineHeight: 18.5}}>
                {item.description ||
                  `${item.type ? item.type.toUpperCase() : 'Global'} streaming library for movies and web series`}
              </Text>

              {item.highlights && item.highlights.length > 0 ? (
                <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4}}>
                  {item.highlights.slice(0, 3).map(tag => (
                    <View
                      key={tag}
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 3,
                        borderRadius: 9,
                        backgroundColor: theme.glass,
                        borderWidth: 1,
                        borderColor: theme.border,
                      }}>
                      <Text style={{color: theme.text, fontSize: 11, fontWeight: '700'}}>
                        {tag}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          </Pressable>

          {/* Bottom Actions Row */}
          <View style={{height: 1, backgroundColor: theme.border}} />
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8}}>
            {busy ? (
              <View
                style={{
                  flex: 1,
                  height: 42,
                  borderRadius: 16,
                  backgroundColor: theme.glassStrong,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}>
                <ActivityIndicator size="small" color={theme.text} />
                <Text style={{color: theme.text, fontSize: 13.5, fontWeight: '700'}}>
                  Installing...
                </Text>
              </View>
            ) : isInstalled ? (
              <>
                <AnimatedPressable
                  scaleTo={0.96}
                  onPress={() => {
                    setActiveProvider(item.value);
                    showToast(`Active source: ${item.display_name}`);
                  }}
                  style={{
                    flex: 1,
                    height: 42,
                    borderRadius: 16,
                    backgroundColor: isActive ? 'rgba(52,211,153,0.16)' : theme.glassStrong,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}>
                  {isActive ? <Check size={16} color={theme.success} /> : null}
                  <Text style={{color: isActive ? theme.success : theme.text, fontWeight: '800', fontSize: 13}}>
                    {isActive ? t('activeBadge') : t('activateBtn')}
                  </Text>
                </AnimatedPressable>

                {hasUpdate ? (
                  <AnimatedPressable
                    scaleTo={0.95}
                    onPress={() => void handleInstallOrUpdate(item)}
                    style={{
                      height: 42,
                      paddingHorizontal: 14,
                      borderRadius: 16,
                      backgroundColor: theme.navActiveBg,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Text style={{color: theme.navActiveText, fontWeight: '800', fontSize: 13}}>
                      {t('updateBtn')}
                    </Text>
                  </AnimatedPressable>
                ) : null}

                {canConfigure ? (
                  <AnimatedPressable
                    scaleTo={0.94}
                    onPress={() => void openProviderSettings(item)}
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 16,
                      backgroundColor: theme.glassStrong,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Settings size={17} color={theme.text} />
                  </AnimatedPressable>
                ) : null}

                <AnimatedPressable
                  scaleTo={0.94}
                  onPress={() => handleUninstall(item)}
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 16,
                    backgroundColor: theme.glassStrong,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Trash2 size={16} color={theme.danger} />
                </AnimatedPressable>
              </>
            ) : (
              <AnimatedPressable
                scaleTo={0.96}
                onPress={() => void handleInstallOrUpdate(item)}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 16,
                  backgroundColor: theme.navActiveBg,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}>
                <Download size={16} color={theme.navActiveText} />
                <Text style={{color: theme.navActiveText, fontWeight: '800', fontSize: 14}}>
                  {t('installBtn')}
                </Text>
              </AnimatedPressable>
            )}
          </View>
        </GlassSurface>
      );
    },
    [
      busyKey,
      installedByKey,
      activeValue,
      theme,
      setActiveProvider,
      t,
      handleInstallOrUpdate,
      handleUninstall,
      openProviderSettings,
    ],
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
            {t('providersTitle')}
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
              {t('addProviderBtn')}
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

      {/* Available / Installed Segmented Toggle */}
      {(manifestProviders.length > 0 || installedList.length > 0) ? (
        <View style={{paddingHorizontal: 18, marginBottom: 12}}>
          <GlassSurface radius={22} style={{flexDirection: 'row', padding: 4, gap: 4}}>
            {[
              {id: 'available' as const, label: `${t('availableTab')} (${availableList.length})`},
              {id: 'installed' as const, label: `${t('installedTab')} (${installedList.length})`},
            ].map(item => {
              const on = tab === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setTab(item.id)}
                  style={{
                    flex: 1,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: on ? theme.navActiveBg : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text
                    style={{
                      color: on ? theme.navActiveText : theme.muted,
                      fontWeight: '700',
                      fontSize: 13.5,
                    }}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </GlassSurface>
        </View>
      ) : null}

      {loading && manifestProviders.length === 0 ? (
        <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      ) : visibleList.length === 0 ? (
        <View style={{flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32}}>
          <Text style={{color: theme.text, fontSize: 22, fontWeight: '800', textAlign: 'center', letterSpacing: -0.4}}>
            {sources.length === 0
              ? t('noProviderSourceTitle')
              : tab === 'available'
                ? t('allInstalledTitle')
                : t('nothingInstalledTitle')}
          </Text>
          <Text style={{color: theme.muted, fontSize: 14, textAlign: 'center', marginTop: 8, marginBottom: 22, lineHeight: 20}}>
            {t('addSourceSub')}
          </Text>
          {sources.length === 0 ? (
            <AmberButton label={t('addProviderBtn')} onPress={() => setShowAdd(true)} />
          ) : null}
        </View>
      ) : (
        <FlatList
          data={visibleList}
          keyExtractor={item => providerKey(item.source?.author, item.value)}
          extraData={{busyKey, activeValue, installedSize: installedByKey.size}}
          removeClippedSubviews
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={7}
          contentContainerStyle={{paddingHorizontal: 18, paddingBottom: 110, gap: 12}}
          renderItem={renderItem}
        />
      )}

      {/* Minimal 1-Field + 1-Button Add Provider Modal */}
      <Modal
        visible={showAdd}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => setShowAdd(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{flex: 1}}>
          <Animated.View
            entering={FadeIn.duration(180)}
            style={{
              flex: 1,
              backgroundColor: 'rgba(0,0,0,0.72)',
              justifyContent: 'center',
              padding: 22,
            }}>
            <Animated.View entering={FadeIn.duration(180).easing(Easing.bezier(0.32, 0.72, 0, 1))}>
              <GlassSurface strong radius={28} style={{backgroundColor: theme.sheet, padding: 22, gap: 16}}>
                <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                  <Text style={{color: theme.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4}}>
                    {t('addProviderModalTitle')}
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
                  placeholder={t('addProviderPlaceholder')}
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
        </KeyboardAvoidingView>
      </Modal>

      {/* Per-Provider Settings Modal */}
      <Modal
        visible={Boolean(settingsTarget)}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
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
              paddingBottom: Math.max(24, insets.bottom + 14),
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
              {settingsLoading ? (
                <ActivityIndicator size="large" color={theme.text} style={{marginVertical: 24}} />
              ) : settingsFields.length === 0 ? (
                <Text style={{color: theme.muted, fontSize: 14}}>
                  No configurable settings found for this provider.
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
                            <Text style={{color: theme.muted, fontSize: 12, marginTop: 2}}>{field.description}</Text>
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
                        {field.description ? (
                          <Text style={{color: theme.muted, fontSize: 12}}>{field.description}</Text>
                        ) : null}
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
                        onPress={async () => {
                          await providerManager.runProviderSettingAction(settingsTarget!.value, field.key);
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
