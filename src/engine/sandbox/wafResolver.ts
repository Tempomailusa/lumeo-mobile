import {Linking} from 'react-native';
import {create} from 'zustand';
import {providerAuthor} from '../providers/providerScope';
import type {OpenWebViewOptions, OpenWebViewResult} from '../providers/types';
import {settingsStorage} from '../storage/settingsStore';

export interface WafChallengeRequest {
  id: number;
  url: string;
  author: string;
  options?: OpenWebViewOptions;
  resolve: (result: OpenWebViewResult) => void;
  reject: (err: Error) => void;
}

interface WafStoreState {
  current: WafChallengeRequest | null;
  queue: WafChallengeRequest[];
  enqueue: (req: WafChallengeRequest) => void;
  finishCurrent: () => void;
}

export const useWafStore = create<WafStoreState>((set, get) => ({
  current: null,
  queue: [],
  enqueue: req => {
    const {current, queue} = get();
    if (!current) set({current: req});
    else set({queue: [...queue, req]});
  },
  finishCurrent: () => {
    const {queue} = get();
    const [next, ...rest] = queue;
    set({current: next ?? null, queue: rest});
  },
}));

let nextId = 1;

export const openWebView = (
  url: string,
  options?: OpenWebViewOptions,
  author?: string,
): Promise<OpenWebViewResult> =>
  new Promise((resolve, reject) => {
    if (settingsStorage.isSkipWebView()) {
      void Linking.openURL(url).catch(() => {});
      reject(new Error('Opened verification page in external browser (Skip in-app WebView enabled)'));
      return;
    }
    useWafStore.getState().enqueue({
      id: nextId++,
      url,
      author: providerAuthor(author),
      options,
      resolve,
      reject,
    });
  });
