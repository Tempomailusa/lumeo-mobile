import React, {useState} from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  Award,
  ChevronRight,
  Cloud,
  Database,
  Download,
  Globe,
  Palette,
  Play,
  RefreshCw,
  Search,
  Shield,
  Smartphone,
  UserCheck,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme, useThemeStore} from '../../design-system/ThemeProvider';
import {toggleByeDpi} from '../../engine/network/byeDpiService';
import {DOH_PRESETS, setDohPreset} from '../../engine/network/dohService';
import {toggleWarp} from '../../engine/network/warpService';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {cacheStorage} from '../../engine/storage/mmkv';
import {useProfilesStore} from '../../engine/storage/profilesStore';
import {settingsStorage, type DohPreset} from '../../engine/storage/settingsStore';
import {ADS_ENABLED, isAdFreeActive, unlock24HourAdFreePass} from '../ads/adManager';

interface SettingsScreenProps {
  onOpenProviders: () => void;
  onOpenDownloadSettings: () => void;
  onOpenProfiles: () => void;
}

const DOH_ORDER: DohPreset[] = ['cloudflare', 'google', 'quad9', 'adguard', 'off'];
const LANG_OPTIONS = ['auto', 'en', 'hi', 'ta', 'te', 'ja'] as const;

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onOpenProviders,
  onOpenDownloadSettings,
  onOpenProfiles,
}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const {mode, setMode} = useThemeStore();
  const {activeValue, setActive, getVisibleProviders} = useProviderStore();
  const activeProfile = useProfilesStore(s =>
    s.profiles.find(p => p.id === s.activeProfileId) || s.profiles[0],
  );
  const visibleProviders = getVisibleProviders();

  const [query, setQuery] = useState('');
  const [warp, setWarp] = useState(() => settingsStorage.isWarpEnabled());
  const [byedpi, setByedpi] = useState(() => settingsStorage.isByeDpiEnabled());
  const [doh, setDoh] = useState<DohPreset>(() => settingsStorage.getDohPreset());
  const [hideAdult, setHideAdult] = useState(() => settingsStorage.isHideAdultProviders());
  const [autoUpd, setAutoUpd] = useState(() => settingsStorage.isAutoUpdateProviders());
  const [haptic, setHaptic] = useState(() => settingsStorage.isHapticEnabled());
  const [holdPrev, setHoldPrev] = useState(() => settingsStorage.isHoldPreviewEnabled());
  const [autoNext, setAutoNext] = useState(() => settingsStorage.isAutoNextEnabled());
  const [audioLang, setAudioLang] = useState(() => settingsStorage.getPreferredAudioLang());
  const [subLang, setSubLang] = useState(() => settingsStorage.getPreferredSubLang());
  const [adFree, setAdFree] = useState(() => isAdFreeActive());

  const matches = (label: string) =>
    !query.trim() || label.toLowerCase().includes(query.trim().toLowerCase());

  return (
    <AmbientCanvas>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 18,
          paddingBottom: 130,
        }}>
        <Text style={{color: theme.text, fontSize: 34, fontWeight: '800', letterSpacing: -0.9, marginBottom: 16}}>
          Settings
        </Text>

        {/* Search Settings */}
        <GlassSurface
          radius={26}
          style={{
            height: 50,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            marginBottom: 18,
          }}>
          <Search size={18} color={theme.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search settings"
            placeholderTextColor={theme.muted}
            style={{flex: 1, color: theme.text, fontSize: 15.5, fontWeight: '600'}}
          />
        </GlassSurface>

        {/* Content Provider Quick Horizontal Cards */}
        <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 10}}>
          Content provider
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{marginHorizontal: -18}}
          contentContainerStyle={{paddingHorizontal: 18, gap: 10}}>
          {visibleProviders.map(p => {
            const on = p.value === activeValue;
            return (
              <Pressable
                key={p.value}
                onPress={() => {
                  setActive(p.value);
                  showToast(`Source: ${p.display_name}`);
                }}
                style={{
                  width: 98,
                  height: 76,
                  borderRadius: 20,
                  backgroundColor: on ? 'rgba(255,181,46,0.16)' : theme.glass,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? '#FFB52E' : theme.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}>
                {p.icon ? (
                  <Image source={{uri: p.icon}} style={{width: 28, height: 28, borderRadius: 8}} />
                ) : (
                  <View style={{width: 28, height: 28, borderRadius: 8, backgroundColor: theme.amberEnd, alignItems: 'center', justifyContent: 'center'}}>
                    <Text style={{color: theme.amberInk, fontWeight: '800'}}>{p.display_name[0]}</Text>
                  </View>
                )}
                <Text numberOfLines={1} style={{color: theme.text, fontSize: 12, fontWeight: '700', paddingHorizontal: 4}}>
                  {p.display_name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <GlassSurface radius={26} style={{marginTop: 12, overflow: 'hidden'}}>
          <Pressable
            onPress={onOpenProviders}
            style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Palette size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Provider Manager</Text>
              <Text style={{color: theme.muted, fontSize: 12}}>Install, update, and configure sources</Text>
            </View>
            <ChevronRight size={18} color={theme.muted} />
          </Pressable>
        </GlassSurface>

        {/* Network */}
        <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 24, marginBottom: 10}}>
          Network
        </Text>
        <GlassSurface radius={26} style={{overflow: 'hidden'}}>
          {matches('WARP Mode') ? (
            <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
              <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                <Cloud size={18} color={theme.text} />
              </View>
              <View style={{flex: 1}}>
                <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>WARP Mode</Text>
                <Text style={{color: theme.muted, fontSize: 12}}>Bypass ISP blocks with Cloudflare WARP</Text>
              </View>
              <Switch
                value={warp}
                onValueChange={async v => {
                  setWarp(v);
                  if (v) setByedpi(false);
                  await toggleWarp(v);
                }}
              />
            </View>
          ) : null}

          {matches('AntiDPI ByeDPI') ? (
            <>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                  <Shield size={18} color={theme.text} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>AntiDPI Mode</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>Bypass ISP blocking without VPN</Text>
                </View>
                <Switch
                  value={byedpi}
                  onValueChange={async v => {
                    setByedpi(v);
                    if (v) setWarp(false);
                    await toggleByeDpi(v);
                  }}
                />
              </View>
            </>
          ) : null}

          {matches('DNS over HTTPS') ? (
            <>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <Pressable
                onPress={async () => {
                  const next = DOH_ORDER[(DOH_ORDER.indexOf(doh) + 1) % DOH_ORDER.length];
                  setDoh(next);
                  await setDohPreset(next);
                  showToast(`DNS: ${DOH_PRESETS[next].label}`);
                }}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                  <Globe size={18} color={theme.text} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>DNS over HTTPS</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{DOH_PRESETS[doh].label}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </Pressable>
            </>
          ) : null}
        </GlassSurface>

        {/* Options */}
        <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 24, marginBottom: 10}}>
          Options & Profiles
        </Text>
        <GlassSurface radius={26} style={{overflow: 'hidden'}}>
          {/* Appearance Dark / Light matching movie app.html */}
          <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Palette size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Appearance</Text>
              <Text style={{color: theme.muted, fontSize: 12}}>Currently {mode}</Text>
            </View>
            <GlassSurface radius={18} style={{flexDirection: 'row', padding: 3, gap: 2}}>
              {(['dark', 'light'] as const).map(m => (
                <Pressable
                  key={m}
                  onPress={() => setMode(m)}
                  style={{
                    paddingHorizontal: 12,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: mode === m ? theme.text : 'transparent',
                    justifyContent: 'center',
                  }}>
                  <Text
                    style={{
                      color: mode === m ? theme.bg : theme.muted,
                      fontSize: 12,
                      fontWeight: '700',
                      textTransform: 'capitalize',
                    }}>
                    {m}
                  </Text>
                </Pressable>
              ))}
            </GlassSurface>
          </View>

          <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
          <Pressable
            onPress={onOpenProfiles}
            style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <UserCheck size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Profiles & PIN Lock</Text>
              <Text style={{color: theme.muted, fontSize: 12}}>
                Active: {activeProfile.name} {activeProfile.isKids ? '(Kids Mode)' : ''}
              </Text>
            </View>
            <ChevronRight size={18} color={theme.muted} />
          </Pressable>

          <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
          <Pressable
            onPress={onOpenDownloadSettings}
            style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Download size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Downloads</Text>
              <Text style={{color: theme.muted, fontSize: 12}}>Location, Wi-Fi only, speed & queue</Text>
            </View>
            <ChevronRight size={18} color={theme.muted} />
          </Pressable>

          {ADS_ENABLED ? (
            <>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <Pressable
                onPress={async () => {
                  const ok = await unlock24HourAdFreePass();
                  setAdFree(isAdFreeActive());
                  showToast(ok ? 'Unlocked 24h Ad-Free Pass!' : 'Ad reward not completed');
                }}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                  <Award size={18} color={theme.amberEnd} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>24h Ad-Free Pass</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    {adFree ? 'Ad-Free pass is currently active' : 'Watch 1 short ad to hide banners for 24h'}
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </Pressable>
            </>
          ) : null}
        </GlassSurface>

        {/* Preferences */}
        <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 24, marginBottom: 10}}>
          Player & Provider Preferences
        </Text>
        <GlassSurface radius={26} style={{overflow: 'hidden'}}>
          <Pressable
            onPress={() => {
              const next = LANG_OPTIONS[(LANG_OPTIONS.indexOf(audioLang as any) + 1) % LANG_OPTIONS.length];
              setAudioLang(next);
              settingsStorage.setPreferredAudioLang(next);
              showToast(`Preferred Audio: ${next.toUpperCase()}`);
            }}
            style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Play size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Preferred Audio Language</Text>
              <Text style={{color: theme.muted, fontSize: 12}}>Auto-select: {audioLang.toUpperCase()}</Text>
            </View>
            <ChevronRight size={18} color={theme.muted} />
          </Pressable>

          <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
          <Pressable
            onPress={() => {
              const next = LANG_OPTIONS[(LANG_OPTIONS.indexOf(subLang as any) + 1) % LANG_OPTIONS.length];
              setSubLang(next);
              settingsStorage.setPreferredSubLang(next);
              showToast(`Preferred Subtitles: ${next.toUpperCase()}`);
            }}
            style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Play size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Preferred Subtitle Language</Text>
              <Text style={{color: theme.muted, fontSize: 12}}>Auto-select: {subLang.toUpperCase()}</Text>
            </View>
            <ChevronRight size={18} color={theme.muted} />
          </Pressable>

          <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
          <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Shield size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Hide 18+ providers</Text>
              <Text style={{color: theme.muted, fontSize: 12}}>Hide from browsing and Provider Manager</Text>
            </View>
            <Switch
              value={hideAdult}
              onValueChange={v => {
                setHideAdult(v);
                settingsStorage.setHideAdultProviders(v);
                useProviderStore.getState().refresh();
              }}
            />
          </View>

          <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
          <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <RefreshCw size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Auto update providers</Text>
              <Text style={{color: theme.muted, fontSize: 12}}>Install updates automatically</Text>
            </View>
            <Switch
              value={autoUpd}
              onValueChange={v => {
                setAutoUpd(v);
                settingsStorage.setAutoUpdateProviders(v);
              }}
            />
          </View>

          <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
          <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Smartphone size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Haptic feedback</Text>
              <Text style={{color: theme.muted, fontSize: 12}}>Subtle vibration for actions</Text>
            </View>
            <Switch
              value={haptic}
              onValueChange={v => {
                setHaptic(v);
                settingsStorage.setHapticEnabled(v);
              }}
            />
          </View>

          <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
          <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Play size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Auto-play next episode</Text>
              <Text style={{color: theme.muted, fontSize: 12}}>Continue automatically when episode ends</Text>
            </View>
            <Switch
              value={autoNext}
              onValueChange={v => {
                setAutoNext(v);
                settingsStorage.setAutoNextEnabled(v);
              }}
            />
          </View>

          <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
          <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Play size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Hold to preview</Text>
              <Text style={{color: theme.muted, fontSize: 12}}>Hold a title to preview details</Text>
            </View>
            <Switch
              value={holdPrev}
              onValueChange={v => {
                setHoldPrev(v);
                settingsStorage.setHoldPreviewEnabled(v);
              }}
            />
          </View>

          <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
          <Pressable
            onPress={() => {
              cacheStorage.clearAll();
              showToast('Metadata cache cleared');
            }}
            style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
            <View style={{width: 38, height: 38, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
              <Database size={18} color={theme.text} />
            </View>
            <View style={{flex: 1}}>
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Clear metadata cache</Text>
              <Text style={{color: theme.muted, fontSize: 12}}>Free up cached catalog & poster memory</Text>
            </View>
            <ChevronRight size={18} color={theme.muted} />
          </Pressable>
        </GlassSurface>
      </ScrollView>
    </AmbientCanvas>
  );
};
