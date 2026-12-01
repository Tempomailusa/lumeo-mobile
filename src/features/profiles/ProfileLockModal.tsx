import React, {useState} from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import {Fingerprint, Lock, Pencil, Plus, ShieldCheck, Trash2, User, X} from 'lucide-react-native';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useT} from '../../engine/i18n/i18nStore';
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
  const {t} = useT();
  const {
    profiles,
    activeProfileId,
    biometricEnabled,
    switchProfile,
    addProfile,
    updateProfile,
    removeProfile,
    setProfilePin,
    setBiometricEnabled,
  } = useProfilesStore();
  const reloadLibrary = useLibraryStore(s => s.reloadForActiveProfile);

  const [pinTarget, setPinTarget] = useState<LumeoProfile | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinSetupTarget, setPinSetupTarget] = useState<LumeoProfile | null>(null);
  const [setupPinInput, setSetupPinInput] = useState('');
  const [editTarget, setEditTarget] = useState<LumeoProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('#FF9A1F');
  const [editKids, setEditKids] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newKids, setNewKids] = useState(false);
  const [newPin, setNewPin] = useState('');

  const handleToggleBiometric = async (next: boolean) => {
    if (!next) {
      setBiometricEnabled(false);
      showToast('Biometric unlock disabled');
      return;
    }
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      if (!hasHw) {
        showToast('Biometric hardware not available on this device');
        return;
      }
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!enrolled) {
        showToast('Set up fingerprint or face unlock in Android Settings first');
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Confirm biometrics to enable Biometric Unlock',
        cancelLabel: 'Cancel',
        fallbackLabel: 'Use PIN',
      });
      if (res.success) {
        setBiometricEnabled(true);
        showToast('Biometric unlock enabled');
      } else {
        showToast('Biometric verification canceled');
      }
    } catch {
      showToast('Could not verify biometrics');
    }
  };

  const handleSaveCustomPin = () => {
    if (!pinSetupTarget) return;
    if (setupPinInput.length !== 4) {
      showToast('Enter a 4-digit PIN');
      return;
    }
    setProfilePin(pinSetupTarget.id, setupPinInput);
    showToast(`PIN updated for ${pinSetupTarget.name}`);
    setSetupPinInput('');
    setPinSetupTarget(null);
  };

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
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{flex: 1}}>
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
              {pinTarget
                ? `Enter PIN for ${pinTarget.name}`
                : pinSetupTarget
                  ? `${pinSetupTarget.pinHash ? 'Manage' : 'Set'} PIN · ${pinSetupTarget.name}`
                  : editTarget
                    ? editTarget.name
                    : creating
                      ? t('profilesPin')
                      : t('profilesPin')}
            </Text>
            <Pressable
              onPress={() => {
                setPinTarget(null);
                setPinSetupTarget(null);
                setEditTarget(null);
                setSetupPinInput('');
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
          ) : pinSetupTarget ? (
            <View style={{gap: 14}}>
              <Text style={{color: theme.muted, fontSize: 13}}>
                Enter a 4-digit PIN to protect {pinSetupTarget.name} profile access.
              </Text>
              <TextInput
                value={setupPinInput}
                onChangeText={t => setSetupPinInput(t.replace(/[^0-9]/g, '').slice(0, 4))}
                keyboardType="number-pad"
                secureTextEntry
                autoFocus
                maxLength={4}
                placeholder="Enter 4-digit PIN"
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
              <AmberButton label="Save 4-Digit PIN" onPress={handleSaveCustomPin} />
              <View style={{flexDirection: 'row', gap: 10}}>
                {pinSetupTarget.pinHash ? (
                  <Pressable
                    onPress={() => {
                      setProfilePin(pinSetupTarget.id, undefined);
                      showToast(`PIN removed from ${pinSetupTarget.name}`);
                      setSetupPinInput('');
                      setPinSetupTarget(null);
                    }}
                    style={{
                      flex: 1,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: 'rgba(255,95,86,0.16)',
                      borderWidth: 1,
                      borderColor: theme.danger,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Text style={{color: theme.danger, fontWeight: '700'}}>Remove PIN</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => {
                    setSetupPinInput('');
                    setPinSetupTarget(null);
                  }}
                  style={{
                    flex: 1,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: theme.glassStrong,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text style={{color: theme.text, fontWeight: '700'}}>Back</Text>
                </Pressable>
              </View>
            </View>
          ) : editTarget ? (
            <View style={{gap: 14}}>
              <TextInput
                value={editName}
                onChangeText={setEditName}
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
              <View style={{gap: 8}}>
                <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '700'}}>Avatar Color</Text>
                <View style={{flexDirection: 'row', gap: 10}}>
                  {['#E4E7F0', '#FF9A1F', '#38BDF8', '#A78BFA', '#34D399', '#F472B6'].map(c => (
                    <Pressable
                      key={c}
                      onPress={() => setEditColor(c)}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: c,
                        borderWidth: editColor === c ? 3 : 1,
                        borderColor: theme.text,
                      }}
                    />
                  ))}
                </View>
              </View>
              {editTarget.id !== 'main' ? (
                <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                  <View>
                    <Text style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>Kids Mode</Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>Hides 18+ providers automatically</Text>
                  </View>
                  <GlassToggle value={editKids} onValueChange={setEditKids} />
                </View>
              ) : null}
              <AmberButton
                label="Save Profile"
                onPress={() => {
                  updateProfile(editTarget.id, {
                    name: editName.trim() || editTarget.name,
                    avatarColor: editColor,
                    isKids: editKids,
                  });
                  reloadLibrary();
                  showToast('Profile updated');
                  setEditTarget(null);
                }}
              />
              <View style={{flexDirection: 'row', gap: 10}}>
                {editTarget.id !== 'main' ? (
                  <Pressable
                    onPress={() => {
                      removeProfile(editTarget.id);
                      reloadLibrary();
                      showToast(`Removed ${editTarget.name}`);
                      setEditTarget(null);
                    }}
                    style={{
                      flex: 1,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: 'rgba(255,95,86,0.16)',
                      borderWidth: 1,
                      borderColor: theme.danger,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexDirection: 'row',
                      gap: 6,
                    }}>
                    <Trash2 size={15} color={theme.danger} />
                    <Text style={{color: theme.danger, fontWeight: '700'}}>Delete</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => setEditTarget(null)}
                  style={{
                    flex: 1,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: theme.glassStrong,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text style={{color: theme.text, fontWeight: '700'}}>Cancel</Text>
                </Pressable>
              </View>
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
                  <Text style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>{t('kidsMode')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('hideAdultProvidersSub')}</Text>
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
                      {p.pinHash ? <Lock size={15} color={theme.muted} /> : null}
                      <Pressable
                        onPress={() => {
                          setEditTarget(p);
                          setEditName(p.name);
                          setEditColor(p.avatarColor);
                          setEditKids(p.isKids);
                        }}
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 12,
                          backgroundColor: theme.glassStrong,
                          borderWidth: 1,
                          borderColor: theme.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        <Pencil size={14} color={theme.text} />
                      </Pressable>
                      {!p.isKids ? (
                        <Pressable
                          onPress={() => {
                            setSetupPinInput('');
                            setPinSetupTarget(p);
                          }}
                          style={{
                            paddingHorizontal: 11,
                            paddingVertical: 6,
                            borderRadius: 12,
                            backgroundColor: theme.glassStrong,
                            borderWidth: 1,
                            borderColor: theme.border,
                          }}>
                          <Text style={{color: theme.text, fontSize: 11.5, fontWeight: '700'}}>
                            {p.pinHash ? 'Manage PIN' : 'Set PIN'}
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
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1}}>
                  <Fingerprint size={20} color={theme.amberEnd} />
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 14.5, fontWeight: '700'}}>
                      Biometric Unlock
                    </Text>
                    <Text style={{color: theme.muted, fontSize: 11.5}}>
                      Require fingerprint or face unlock for protected profiles
                    </Text>
                  </View>
                </View>
                <GlassToggle value={biometricEnabled} onValueChange={v => void handleToggleBiometric(v)} />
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
      </KeyboardAvoidingView>
    </Modal>
  );
};
