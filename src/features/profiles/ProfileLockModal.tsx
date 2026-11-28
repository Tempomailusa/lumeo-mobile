import React, {useState} from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import {Fingerprint, Lock, Plus, ShieldCheck, User, X} from 'lucide-react-native';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {AmberButton} from '../../design-system/components/AmberButton';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {GlassToggle} from '../../design-system/components/GlassToggle';
import {showToast} from '../../design-system/components/ToastHost';
import {useProfilesStore, type LumeoProfile} from '../../engine/storage/profilesStore';
import {useLibraryStore} from '../../engine/library/libraryStore';

interface ProfileLockModalProps {
  visible: boolean;
  onClose: () => void;
}

export const ProfileLockModal: React.FC<ProfileLockModalProps> = ({
  visible,
  onClose,
}) => {
  const theme = useLumeoTheme();
  const {
    profiles,
    activeProfileId,
    biometricEnabled,
    switchProfile,
    addProfile,
    setProfilePin,
    setBiometricEnabled,
  } = useProfilesStore();
  const reloadLibrary = useLibraryStore(s => s.reloadForActiveProfile);

  const [pinTarget, setPinTarget] = useState<LumeoProfile | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newKids, setNewKids] = useState(false);
  const [newPin, setNewPin] = useState('');

  const handleSelectProfile = async (profile: LumeoProfile) => {
    if (!profile.pinHash) {
      switchProfile(profile.id);
      reloadLibrary();
      showToast(`Switched to ${profile.name}`);
      onClose();
      return;
    }

    if (biometricEnabled) {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      if (hasHw) {
        const res = await LocalAuthentication.authenticateAsync({
          promptMessage: `Unlock ${profile.name} profile`,
        });
        if (res.success) {
          useProfilesStore.setState({activeProfileId: profile.id, unlockedSession: true});
          reloadLibrary();
          showToast(`Unlocked ${profile.name}`);
          onClose();
          return;
        }
      }
    }
    setPinInput('');
    setPinTarget(profile);
  };

  const confirmPin = () => {
    if (!pinTarget) return;
    const ok = switchProfile(pinTarget.id, pinInput);
    if (!ok) {
      showToast('Incorrect 4-digit PIN');
      setPinInput('');
      return;
    }
    reloadLibrary();
    showToast(`Switched to ${pinTarget.name}`);
    setPinTarget(null);
    setPinInput('');
    onClose();
  };

  const handleCreate = () => {
    if (!newName.trim()) {
      showToast('Enter a profile name');
      return;
    }
    const created = addProfile(
      newName,
      newKids,
      newPin.length === 4 ? newPin : undefined,
    );
    switchProfile(created.id, newPin.length === 4 ? newPin : undefined);
    reloadLibrary();
    setCreating(false);
    setNewName('');
    setNewPin('');
    setNewKids(false);
    showToast(`Created ${created.name}`);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.75)',
          justifyContent: 'center',
          padding: 20,
        }}>
        <GlassSurface
          strong
          radius={30}
          style={{
            backgroundColor: theme.sheet,
            padding: 20,
            maxHeight: '85%',
          }}>
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14}}>
            <Text style={{color: theme.text, fontSize: 22, fontWeight: '800'}}>
              {pinTarget ? `Enter PIN for ${pinTarget.name}` : creating ? 'New Profile' : 'Profiles & Lock'}
            </Text>
            <Pressable
              onPress={() => {
                setPinTarget(null);
                setCreating(false);
                onClose();
              }}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: theme.glass,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <X size={18} color={theme.text} />
            </Pressable>
          </View>

          {pinTarget ? (
            <View style={{gap: 14}}>
              <TextInput
                value={pinInput}
                onChangeText={t => setPinInput(t.replace(/[^0-9]/g, '').slice(0, 4))}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
                placeholder="4-digit PIN"
                placeholderTextColor={theme.muted}
                style={{
                  height: 52,
                  borderRadius: 18,
                  paddingHorizontal: 16,
                  backgroundColor: theme.glass,
                  borderWidth: 1,
                  borderColor: theme.border,
                  color: theme.text,
                  fontSize: 20,
                  fontWeight: '700',
                  letterSpacing: 8,
                  textAlign: 'center',
                }}
              />
              <AmberButton label="Unlock Profile" onPress={confirmPin} />
            </View>
          ) : creating ? (
            <View style={{gap: 14}}>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder="Profile name"
                placeholderTextColor={theme.muted}
                style={{
                  height: 48,
                  borderRadius: 16,
                  paddingHorizontal: 14,
                  backgroundColor: theme.glass,
                  borderWidth: 1,
                  borderColor: theme.border,
                  color: theme.text,
                  fontSize: 16,
                }}
              />
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                <View>
                  <Text style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>Kids Mode</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>Hides 18+ providers automatically</Text>
                </View>
                <GlassToggle value={newKids} onValueChange={setNewKids} />
              </View>
              <TextInput
                value={newPin}
                onChangeText={t => setNewPin(t.replace(/[^0-9]/g, '').slice(0, 4))}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
                placeholder="Optional 4-digit PIN"
                placeholderTextColor={theme.muted}
                style={{
                  height: 48,
                  borderRadius: 16,
                  paddingHorizontal: 14,
                  backgroundColor: theme.glass,
                  borderWidth: 1,
                  borderColor: theme.border,
                  color: theme.text,
                  fontSize: 16,
                }}
              />
              <AmberButton label="Create Profile" onPress={handleCreate} />
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={{gap: 10}}>
                {profiles.map(p => {
                  const active = p.id === activeProfileId;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => void handleSelectProfile(p)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        padding: 12,
                        borderRadius: 20,
                        backgroundColor: active ? theme.accentSoft : theme.glass,
                        borderWidth: 1.5,
                        borderColor: active ? theme.amberEnd : theme.border,
                        gap: 12,
                      }}>
                      <View
                        style={{
                          width: 42,
                          height: 42,
                          borderRadius: 21,
                          backgroundColor: p.avatarColor,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        {p.isKids ? (
                          <ShieldCheck size={20} color="#111" />
                        ) : (
                          <User size={20} color="#111" />
                        )}
                      </View>
                      <View style={{flex: 1}}>
                        <Text style={{color: theme.text, fontSize: 16, fontWeight: '700'}}>
                          {p.name}
                        </Text>
                        <Text style={{color: theme.muted, fontSize: 12}}>
                          {p.isKids ? 'Kids Safe · 18+ Hidden' : 'Standard Profile'}
                          {p.pinHash ? ' · PIN Protected' : ''}
                        </Text>
                      </View>
                      {p.pinHash ? <Lock size={16} color={theme.muted} /> : null}
                      {!p.isKids && p.id === activeProfileId ? (
                        <Pressable
                          onPress={() => {
                            if (p.pinHash) {
                              setProfilePin(p.id, undefined);
                              showToast('PIN removed');
                            } else {
                              setProfilePin(p.id, '1234');
                              showToast('Default PIN 1234 set (tap again to clear)');
                            }
                          }}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 12,
                            backgroundColor: theme.glassStrong,
                          }}>
                          <Text style={{color: theme.text, fontSize: 11.5, fontWeight: '700'}}>
                            {p.pinHash ? 'Clear PIN' : 'Set PIN'}
                          </Text>
                        </Pressable>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: 16,
                  padding: 12,
                  borderRadius: 18,
                  backgroundColor: theme.glass,
                }}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                  <Fingerprint size={20} color={theme.amberEnd} />
                  <Text style={{color: theme.text, fontSize: 14.5, fontWeight: '700'}}>
                    Biometric Unlock
                  </Text>
                </View>
                <GlassToggle value={biometricEnabled} onValueChange={setBiometricEnabled} />
              </View>

              <Pressable
                onPress={() => setCreating(true)}
                style={{
                  marginTop: 14,
                  height: 46,
                  borderRadius: 23,
                  backgroundColor: theme.glassStrong,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}>
                <Plus size={18} color={theme.text} />
                <Text style={{color: theme.text, fontSize: 14.5, fontWeight: '700'}}>
                  Add New Profile
                </Text>
              </Pressable>
            </ScrollView>
          )}
        </GlassSurface>
      </View>
    </Modal>
  );
};
