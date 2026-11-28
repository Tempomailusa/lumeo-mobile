import {create} from 'zustand';
import type {OpenWebViewOptions, OpenWebViewResult} from '../providers/types';

export interface WafChallengeRequest {
  id: number;
  url: string;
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
): Promise<OpenWebViewResult> =>
  new Promise((resolve, reject) => {
    useWafStore.getState().enqueue({
      id: nextId++,
      url,
      options,
      resolve,
      reject,
    });
  });
