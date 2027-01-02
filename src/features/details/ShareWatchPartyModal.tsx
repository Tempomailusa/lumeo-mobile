import React, {useState} from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import {Copy, Play, Share2, Users, X} from 'lucide-react-native';
import {AmberButton} from '../../design-system/components/AmberButton';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {
  parseLumeoDeepLink,
  shareTitleDeepLink,
} from '../../engine/sharing/deepLinkService';
import {
  useWatchTogetherStore,
  type WatchPartyMedia,
} from '../../engine/watchTogether/watchTogetherService';

interface ShareWatchPartyModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  provider: string;
  infoLink: string;
  poster?: string;
  mediaForParty: WatchPartyMedia | null;
  onStartHostedPlayback: (media: WatchPartyMedia) => void;
  onJoinPartyUrl: (rawInput: string) => Promise<void>;
}

export const ShareWatchPartyModal: React.FC<ShareWatchPartyModalProps> = ({
  visible,
  onClose,
  title,
  provider,
  infoLink,
  poster,
  mediaForParty,
  onStartHostedPlayback,
  onJoinPartyUrl,
}) => {
  const theme = useLumeoTheme();
  const [creatingParty, setCreatingParty] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [joining, setJoining] = useState(false);
  const partyRole = useWatchTogetherStore(s => s.role);
  const partyStatus = useWatchTogetherStore(s => s.status);
  const shareUrl = useWatchTogetherStore(s => s.shareUrl);
  const room = useWatchTogetherStore(s => s.room);
  const code = useWatchTogetherStore(s => s.code);
  const startHostParty = useWatchTogetherStore(s => s.startHostParty);
  const leaveParty = useWatchTogetherStore(s => s.leaveParty);

  const compactInvite = room && code ? `WT:${room}:${code}` : '';
  const isHostingActive = partyRole === 'host' && partyStatus === 'connected';

  const handleShareMovie = async () => {
    onClose();
    await shareTitleDeepLink({
      provider,
      link: infoLink,
      title,
      poster,
    }).catch(() => {});
  };

  const handleStartWatchParty = async () => {
    if (!mediaForParty) {
      showToast('Streams are still loading — try again in a moment');
      return;
    }
    setCreatingParty(true);
    const res = await startHostParty(mediaForParty);
    setCreatingParty(false);
    if (!res.ok) {
      showToast(res.error || 'Could not start Watch Party');
      return;
    }
    showToast('Watch Party room created!');
  };

  const handleSharePartyInvite = async () => {
    if (!shareUrl) return;
    await Share.share({
      title: `Watch Together: ${title}`,
      message:
        `Join my Lumeo Watch Party for "${title}"!\n\n` +
        `Tap to join directly:\n${shareUrl}\n\n` +
        `Or paste Invite Code inside Lumeo -> Join Watch Party:\n${compactInvite}`,
    }).catch(() => {});
  };

  const handleJoinSubmit = async () => {
    const clean = joinInput.trim();
    if (!clean) return;
    const parsed = parseLumeoDeepLink(clean);
    if (!parsed || parsed.kind !== 'watch') {
      showToast('Paste a valid Lumeo Watch Party link or WT:... code');
      return;
    }
    setJoining(true);
    try {
      await onJoinPartyUrl(clean);
      setJoinInput('');
      onClose();
    } finally {
      setJoining(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{flex: 1}}>
        <Pressable
          onPress={onClose}
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.74)',
            justifyContent: 'center',
            padding: 18,
          }}>
          <Pressable onPress={e => e.stopPropagation()}>
            <GlassSurface
              strong
              radius={28}
              style={{
                backgroundColor: theme.sheet,
                padding: 20,
                borderWidth: 1,
                borderColor: theme.topHighlight,
                gap: 14,
              }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1}}>
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: theme.accentSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Share2 size={18} color={theme.amberEnd} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text
                      numberOfLines={1}
                      style={{color: theme.text, fontSize: 18, fontWeight: '800'}}>
                      Share & Watch Together
                    </Text>
                    <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12}}>
                      {title}
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={10}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: theme.glassStrong,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <X size={17} color={theme.text} />
                </Pressable>
              </View>

              {/* 1. Share Direct Movie / Series Link */}
              <AnimatedPressable scaleTo={0.98} onPress={() => void handleShareMovie()}>
                <GlassSurface
                  radius={20}
                  style={{
                    padding: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                  }}>
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 14,
                      backgroundColor: theme.navActiveBg,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Share2 size={18} color={theme.navActiveText} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15, fontWeight: '800'}}>
                      Share Title Link
                    </Text>
                    <Text style={{color: theme.muted, fontSize: 12, marginTop: 2}}>
                      Opens this movie page inside Lumeo (even after fresh setup)
                    </Text>
                  </View>
                </GlassSurface>
              </AnimatedPressable>

              {/* 2. Watch Together Host Section */}
              <GlassSurface radius={20} style={{padding: 14, gap: 10}}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                  <Users size={18} color={theme.amberEnd} />
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15, fontWeight: '800'}}>
                      Watch Together (Synced Room)
                    </Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>
                      Play, pause & seek in sync with friends anywhere
                    </Text>
                  </View>
                </View>

                {isHostingActive && mediaForParty ? (
                  <View style={{gap: 10}}>
                    <View
                      style={{
                        padding: 10,
                        borderRadius: 14,
                        backgroundColor: theme.glassStrong,
                        borderWidth: 1,
                        borderColor: theme.border,
                        gap: 4,
                      }}>
                      <Text style={{color: theme.muted, fontSize: 11, fontWeight: '700'}}>
                        ACTIVE INVITE CODE
                      </Text>
                      <Text
                        selectable
                        numberOfLines={1}
                        style={{color: theme.amberEnd, fontSize: 12.5, fontWeight: '800'}}>
                        {compactInvite}
                      </Text>
                    </View>
                    <View style={{flexDirection: 'row', gap: 8}}>
                      <AmberButton
                        label="Start Playing"
                        height={44}
                        style={{flex: 1}}
                        icon={<Play size={15} color={theme.amberInk} fill={theme.amberInk} />}
                        onPress={() => {
                          onClose();
                          onStartHostedPlayback(mediaForParty);
                        }}
                      />
                      <Pressable
                        onPress={() => void handleSharePartyInvite()}
                        style={{
                          height: 44,
                          paddingHorizontal: 14,
                          borderRadius: 22,
                          backgroundColor: theme.glassStrong,
                          borderWidth: 1,
                          borderColor: theme.border,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                        }}>
                        <Copy size={14} color={theme.text} />
                        <Text style={{color: theme.text, fontSize: 12.5, fontWeight: '800'}}>
                          Invite
                        </Text>
                      </Pressable>
                    </View>
                    <Pressable onPress={leaveParty} style={{alignSelf: 'center', paddingVertical: 2}}>
                      <Text style={{color: theme.danger, fontSize: 12, fontWeight: '700'}}>
                        End Watch Party
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <AmberButton
                    label={creatingParty ? 'Creating Room...' : 'Create Watch Party'}
                    height={44}
                    disabled={creatingParty}
                    icon={
                      creatingParty ? (
                        <ActivityIndicator size="small" color={theme.amberInk} />
                      ) : (
                        <Users size={16} color={theme.amberInk} />
                      )
                    }
                    onPress={() => void handleStartWatchParty()}
                  />
                )}
              </GlassSurface>

              {/* 3. Join Friend's Watch Party */}
              <View style={{gap: 8}}>
                <Text style={{color: theme.muted, fontSize: 12, fontWeight: '700', marginLeft: 4}}>
                  Join Friend's Watch Party
                </Text>
                <View style={{flexDirection: 'row', gap: 8}}>
                  <TextInput
                    value={joinInput}
                    onChangeText={setJoinInput}
                    placeholder="Paste lumeo://watch link or WT:... code"
                    placeholderTextColor={theme.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={{
                      flex: 1,
                      height: 44,
                      borderRadius: 16,
                      paddingHorizontal: 12,
                      backgroundColor: theme.glass,
                      borderWidth: 1,
                      borderColor: theme.border,
                      color: theme.text,
                      fontSize: 13.5,
                      fontWeight: '600',
                    }}
                  />
                  <Pressable
                    disabled={joining || !joinInput.trim()}
                    onPress={() => void handleJoinSubmit()}
                    style={{
                      height: 44,
                      paddingHorizontal: 16,
                      borderRadius: 16,
                      backgroundColor: joinInput.trim() ? theme.navActiveBg : theme.glassStrong,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    {joining ? (
                      <ActivityIndicator size="small" color={theme.navActiveText} />
                    ) : (
                      <Text
                        style={{
                          color: joinInput.trim() ? theme.navActiveText : theme.muted,
                          fontSize: 13,
                          fontWeight: '800',
                        }}>
                        Join
                      </Text>
                    )}
                  </Pressable>
                </View>
              </View>
            </GlassSurface>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
};
