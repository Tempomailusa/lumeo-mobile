import Constants from 'expo-constants';
import {create} from 'zustand';
import {buildWatchTogetherUrl} from '../sharing/deepLinkService';

const DEFAULT_BROKER_URL = 'https://cast.lumeo-app.workers.dev/v1';

function getBrokerBaseUrl(): string {
  const extraUrl = Constants.expoConfig?.extra?.castServiceUrl;
  return typeof extraUrl === 'string' && extraUrl.startsWith('http')
    ? extraUrl.replace(/\/+$/, '')
    : DEFAULT_BROKER_URL;
}

export interface WatchPartyMedia {
  provider: string;
  infoLink: string;
  episodeLink: string;
  title: string;
  episodeTitle?: string;
  poster?: string;
  type: string;
}

export interface WatchPartySyncState {
  playing: boolean;
  positionSec: number;
  title?: string;
  episodeTitle?: string;
  episodeLink?: string;
  infoLink?: string;
  provider?: string;
  poster?: string;
  type?: string;
  updatedAt: number;
}

export interface WatchPartyRemoteCommand {
  action: 'play' | 'pause' | 'seek';
  positionSec: number;
  issuedAt: number;
}

interface HostAuth {
  kind: 'receiver';
  receiverId: string;
  token: string;
}

interface GuestAuth {
  kind: 'controller';
  receiverId: string;
  controllerId: string;
  token: string;
}

interface WatchTogetherStoreState {
  role: 'idle' | 'host' | 'guest';
  status: 'idle' | 'connecting' | 'connected' | 'error';
  room: string | null;
  code: string | null;
  shareUrl: string | null;
  media: WatchPartyMedia | null;
  peersCount: number;
  remoteState: WatchPartySyncState | null;
  remoteCommand: WatchPartyRemoteCommand | null;
  errorMessage: string | null;

  startHostParty: (media: WatchPartyMedia) => Promise<{
    ok: boolean;
    shareUrl?: string;
    compactCode?: string;
    error?: string;
  }>;
  joinGuestParty: (params: {
    room: string;
    code: string;
    guestName?: string;
    fallbackMedia?: Partial<WatchPartyMedia>;
  }) => Promise<{
    ok: boolean;
    initialState?: WatchPartySyncState | null;
    error?: string;
  }>;
  publishHostState: (state: Omit<WatchPartySyncState, 'updatedAt'>) => void;
  sendGuestCommand: (action: 'play' | 'pause' | 'seek', positionSec: number) => void;
  leaveParty: () => void;
}

let activeAuth: HostAuth | GuestAuth | null = null;
let pollAbort: AbortController | null = null;
let lastPublishedKey = '';
let lastPublishedAt = 0;

async function postBroker(pathQuery: string, body: unknown, signal?: AbortSignal): Promise<any> {
  const url = `${getBrokerBaseUrl()}${pathQuery}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
    signal,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.error) {
    throw new Error(json?.error || `Sync server error (${res.status})`);
  }
  return json;
}

export const useWatchTogetherStore = create<WatchTogetherStoreState>((set, get) => {
  const startHostPollLoop = (auth: HostAuth, room: string) => {
    pollAbort?.abort();
    const ctrl = new AbortController();
    pollAbort = ctrl;

    const run = async () => {
      while (!ctrl.signal.aborted && get().role === 'host') {
        try {
          const data = await postBroker(
            `?room=${encodeURIComponent(room)}`,
            {op: 'poll', auth},
            ctrl.signal,
          );
          const msgs: any[] = Array.isArray(data?.messages) ? data.messages : [];
          for (const msg of msgs) {
            if (msg?.type === 'PAIR_REQUEST' && msg.requestId) {
              // Auto-approve friends joining with the Watch Party room link/code
              await postBroker(
                `?room=${encodeURIComponent(room)}`,
                {op: 'confirm', auth, requestId: msg.requestId, allow: true},
                ctrl.signal,
              ).catch(() => {});
            } else if (msg?.type === 'CONTROLLER_CONNECTED') {
              set(s => ({peersCount: s.peersCount + 1}));
              const curMedia = get().media;
              const curState = get().remoteState;
              if (curMedia) {
                void postBroker(`?room=${encodeURIComponent(room)}`, {
                  op: 'send',
                  auth,
                  message: {
                    type: 'STATE',
                    playing: curState?.playing ?? true,
                    positionSec: curState?.positionSec ?? 0,
                    title: curMedia.title,
                    episodeTitle: curMedia.episodeTitle,
                    episodeLink: curMedia.episodeLink,
                    infoLink: curMedia.infoLink,
                    provider: curMedia.provider,
                    poster: curMedia.poster,
                    mediaType: curMedia.type,
                    updatedAt: Date.now(),
                  },
                }).catch(() => {});
              }
            } else if (msg?.type === 'CONTROLLER_DISCONNECT') {
              set(s => ({peersCount: Math.max(0, s.peersCount - 1)}));
            } else if (msg?.type === 'COMMAND' && msg.action) {
              set({
                remoteCommand: {
                  action: msg.action,
                  positionSec: Number(msg.positionSec || 0),
                  issuedAt: Date.now(),
                },
              });
            }
          }
        } catch {
          if (ctrl.signal.aborted) break;
          await new Promise(r => setTimeout(r, 1500));
        }
      }
    };
    void run();
  };

  const startGuestPollLoop = (auth: GuestAuth, room: string) => {
    pollAbort?.abort();
    const ctrl = new AbortController();
    pollAbort = ctrl;

    const run = async () => {
      while (!ctrl.signal.aborted && get().role === 'guest') {
        try {
          const data = await postBroker(
            `?room=${encodeURIComponent(room)}`,
            {op: 'poll', auth},
            ctrl.signal,
          );
          const msgs: any[] = Array.isArray(data?.messages) ? data.messages : [];
          for (const msg of msgs) {
            if (msg?.type === 'STATE') {
              set({
                remoteState: {
                  playing: Boolean(msg.playing),
                  positionSec: Number(msg.positionSec || 0),
                  title: msg.title,
                  episodeTitle: msg.episodeTitle,
                  episodeLink: msg.episodeLink,
                  infoLink: msg.infoLink,
                  provider: msg.provider,
                  poster: msg.poster,
                  type: msg.mediaType || msg.type,
                  updatedAt: Number(msg.updatedAt || Date.now()),
                },
              });
            }
          }
        } catch {
          if (ctrl.signal.aborted) break;
          await new Promise(r => setTimeout(r, 1500));
        }
      }
    };
    void run();
  };

  return {
    role: 'idle',
    status: 'idle',
    room: null,
    code: null,
    shareUrl: null,
    media: null,
    peersCount: 0,
    remoteState: null,
    remoteCommand: null,
    errorMessage: null,

    startHostParty: async media => {
      get().leaveParty();
      set({
        role: 'host',
        status: 'connecting',
        media,
        peersCount: 0,
        errorMessage: null,
      });
      try {
        const reg = await postBroker('', {
          op: 'register',
          name: `Watch Party · ${media.title}`.slice(0, 60),
          capabilities: {watchTogether: true},
        });
        const receiverId = String(reg?.identity?.receiverId || '');
        const token = String(reg?.identity?.token || '');
        const code = String(reg?.code || '');
        const room = receiverId.split('.')[0];
        if (!room || !token || !code) {
          throw new Error('Could not initialize Watch Party room');
        }
        const auth: HostAuth = {kind: 'receiver', receiverId, token};
        activeAuth = auth;
        const shareUrl = buildWatchTogetherUrl({
          room,
          code,
          provider: media.provider,
          link: media.infoLink,
          episodeLink: media.episodeLink,
          title: media.title,
          episodeTitle: media.episodeTitle,
          poster: media.poster,
          type: media.type,
        });
        set({
          role: 'host',
          status: 'connected',
          room,
          code,
          shareUrl,
          remoteState: {
            playing: true,
            positionSec: 0,
            title: media.title,
            episodeTitle: media.episodeTitle,
            episodeLink: media.episodeLink,
            infoLink: media.infoLink,
            provider: media.provider,
            poster: media.poster,
            type: media.type,
            updatedAt: Date.now(),
          },
        });
        startHostPollLoop(auth, room);
        return {ok: true, shareUrl, compactCode: `WT:${room}:${code}`};
      } catch (e: any) {
        set({
          role: 'idle',
          status: 'error',
          errorMessage: e?.message || 'Watch Together server unreachable',
        });
        return {ok: false, error: e?.message || 'Watch Together server unreachable'};
      }
    },

    joinGuestParty: async ({room, code, guestName, fallbackMedia}) => {
      get().leaveParty();
      const cleanRoom = room.trim().toLowerCase();
      const cleanCode = code.trim();
      set({
        role: 'guest',
        status: 'connecting',
        room: cleanRoom,
        code: cleanCode,
        errorMessage: null,
      });
      try {
        const pair = await postBroker(`?room=${encodeURIComponent(cleanRoom)}`, {
          op: 'pair',
          code: cleanCode,
          name: guestName || 'Lumeo Guest',
        });
        const requestId = String(pair?.requestId || '');
        const secret = String(pair?.secret || '');
        if (!requestId || !secret) {
          throw new Error('Watch Party room not found or expired');
        }

        let grant: any = null;
        for (let attempt = 0; attempt < 22; attempt++) {
          if (get().role !== 'guest') return {ok: false, error: 'Cancelled'};
          const statusRes = await postBroker(`?room=${encodeURIComponent(cleanRoom)}`, {
            op: 'pairStatus',
            requestId,
            secret,
          });
          if (statusRes?.status === 'approved' && statusRes?.grant) {
            grant = statusRes.grant;
            break;
          }
          if (statusRes?.status === 'rejected') {
            throw new Error('Watch Party host declined');
          }
          await new Promise(r => setTimeout(r, 700));
        }

        if (!grant?.receiverId || !grant?.controllerId || !grant?.token) {
          throw new Error('Timed out waiting for Watch Party host');
        }

        const auth: GuestAuth = {
          kind: 'controller',
          receiverId: grant.receiverId,
          controllerId: grant.controllerId,
          token: grant.token,
        };
        activeAuth = auth;
        await postBroker(`?room=${encodeURIComponent(cleanRoom)}`, {
          op: 'connect',
          auth,
        });

        const initialMedia: WatchPartyMedia | null = fallbackMedia?.infoLink
          ? {
              provider: fallbackMedia.provider || '',
              infoLink: fallbackMedia.infoLink,
              episodeLink: fallbackMedia.episodeLink || fallbackMedia.infoLink,
              title: fallbackMedia.title || 'Watch Party',
              episodeTitle: fallbackMedia.episodeTitle,
              poster: fallbackMedia.poster,
              type: fallbackMedia.type || 'movie',
            }
          : null;

        set({
          role: 'guest',
          status: 'connected',
          room: cleanRoom,
          code: cleanCode,
          media: initialMedia,
          peersCount: 1,
        });
        startGuestPollLoop(auth, cleanRoom);
        return {ok: true, initialState: get().remoteState};
      } catch (e: any) {
        set({
          role: 'idle',
          status: 'error',
          errorMessage: e?.message || 'Could not join Watch Party',
        });
        return {ok: false, error: e?.message || 'Could not join Watch Party'};
      }
    },

    publishHostState: next => {
      const {role, status, room, media} = get();
      if (role !== 'host' || status !== 'connected' || !room) return;
      if (!activeAuth || activeAuth.kind !== 'receiver') return;

      const now = Date.now();
      const roundedPos = Math.round(next.positionSec);
      const stateKey = `${next.playing ? 1 : 0}_${Math.floor(roundedPos / 3)}_${next.episodeLink || ''}`;
      if (stateKey === lastPublishedKey && now - lastPublishedAt < 2500) {
        return;
      }
      lastPublishedKey = stateKey;
      lastPublishedAt = now;

      const fullState: WatchPartySyncState = {
        ...next,
        title: next.title || media?.title,
        episodeTitle: next.episodeTitle || media?.episodeTitle,
        episodeLink: next.episodeLink || media?.episodeLink,
        infoLink: next.infoLink || media?.infoLink,
        provider: next.provider || media?.provider,
        poster: next.poster || media?.poster,
        type: next.type || media?.type,
        updatedAt: now,
      };
      set({remoteState: fullState});

      const authSnapshot = activeAuth;
      void postBroker(`?room=${encodeURIComponent(room)}`, {
        op: 'send',
        auth: authSnapshot,
        message: {
          type: 'STATE',
          playing: fullState.playing,
          positionSec: fullState.positionSec,
          title: fullState.title,
          episodeTitle: fullState.episodeTitle,
          episodeLink: fullState.episodeLink,
          infoLink: fullState.infoLink,
          provider: fullState.provider,
          poster: fullState.poster,
          mediaType: fullState.type,
          updatedAt: now,
        },
      }).catch(() => {});
    },

    sendGuestCommand: (action, positionSec) => {
      const {role, status, room} = get();
      if (role !== 'guest' || status !== 'connected' || !room) return;
      if (!activeAuth || activeAuth.kind !== 'controller') return;
      const authSnapshot = activeAuth;
      void postBroker(`?room=${encodeURIComponent(room)}`, {
        op: 'send',
        auth: authSnapshot,
        message: {
          type: 'COMMAND',
          action,
          positionSec,
        },
      }).catch(() => {});
    },

    leaveParty: () => {
      const curRoom = get().room;
      const authSnapshot = activeAuth;
      pollAbort?.abort();
      pollAbort = null;
      activeAuth = null;
      lastPublishedKey = '';
      lastPublishedAt = 0;

      if (curRoom && authSnapshot) {
        if (authSnapshot.kind === 'receiver') {
          void postBroker(`?room=${encodeURIComponent(curRoom)}`, {
            op: 'unregister',
            auth: authSnapshot,
          }).catch(() => {});
        } else {
          void postBroker(`?room=${encodeURIComponent(curRoom)}`, {
            op: 'send',
            auth: authSnapshot,
            message: {type: 'CONTROLLER_DISCONNECT'},
          }).catch(() => {});
        }
      }

      set({
        role: 'idle',
        status: 'idle',
        room: null,
        code: null,
        shareUrl: null,
        media: null,
        peersCount: 0,
        remoteState: null,
        remoteCommand: null,
        errorMessage: null,
      });
    },
  };
});
