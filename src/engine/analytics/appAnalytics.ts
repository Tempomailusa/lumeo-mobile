import {AppState, Dimensions, Platform} from 'react-native';
import Constants from 'expo-constants';
import NetInfo from '@react-native-community/netinfo';
import axios from 'axios';
import {useI18nStore} from '../i18n/i18nStore';
import {useProviderStore} from '../providers/activeProviderStore';
import {appStorage} from '../storage/mmkv';
import {settingsStorage} from '../storage/settingsStore';

export const ANALYTICS_ENDPOINT = 'https://tempomailusa.com/api/v1/lumeo/analytics/collect';

const INSTALL_ID_KEY = 'lumeo.analytics.installId';
const FIRST_INSTALL_SENT_KEY = 'lumeo.analytics.firstSent';
const QUEUE_KEY = 'lumeo.analytics.queue.v1';
const MAX_QUEUE_SIZE = 40;
const BATCH_FLUSH_COUNT = 8;
const FLUSH_INTERVAL_MS = 25000;

export type AnalyticsEventName =
  | 'app_install'
  | 'session_start'
  | 'session_end'
  | 'screen_view'
  | 'search_query'
  | 'title_open'
  | 'source_switch'
  | 'play_start'
  | 'play_exit'
  | 'play_quality_change'
  | 'download_start'
  | 'download_pause'
  | 'download_complete'
  | 'download_fail'
  | 'provider_install'
  | 'smart_pick_click';

export interface AnalyticsEvent {
  event_id: string;
  event_name: AnalyticsEventName;
  timestamp: string;
  session_id: string;
  screen?: string;
  props?: Record<string, string | number | boolean | null | undefined>;
}

const randomHex = (len: number): string => {
  let out = '';
  const chars = '0123456789abcdef';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * 16)];
  }
  return out;
};

const generateUuidV4 = (): string =>
  `${randomHex(8)}-${randomHex(4)}-4${randomHex(3)}-${['8', '9', 'a', 'b'][Math.floor(Math.random() * 4)]}${randomHex(3)}-${randomHex(12)}`;

const getInstallId = (): string => {
  const existing = appStorage.getString(INSTALL_ID_KEY);
  if (existing) return existing;
  const fresh = generateUuidV4();
  appStorage.setString(INSTALL_ID_KEY, fresh);
  return fresh;
};

const getDeviceMeta = () => {
  const {width, height} = Dimensions.get('window');
  const constants = Platform.constants as Record<string, any> | undefined;
  const model =
    constants?.Model ||
    constants?.Brand ||
    (Platform.OS === 'android' ? 'Android Device' : 'iOS Device');
  const brand = constants?.Manufacturer || constants?.Brand || Platform.OS;

  return {
    app_version: Constants.expoConfig?.version || '1.0.2',
    platform: Platform.OS,
    os_version: String(Platform.Version ?? ''),
    device_brand: String(brand).slice(0, 48),
    device_model: String(model).slice(0, 64),
    screen_res: `${Math.round(width)}x${Math.round(height)}`,
    timezone: Intl.DateTimeFormat?.()?.resolvedOptions?.()?.timeZone || 'UTC',
  };
};

class AppAnalyticsService {
  private queue: AnalyticsEvent[] = appStorage.getJson<AnalyticsEvent[]>(QUEUE_KEY) || [];
  private sessionId: string = generateUuidV4();
  private sessionStartedAt: number = Date.now();
  private currentScreen: string = 'HomeTab';
  private screensVisited: Set<string> = new Set(['HomeTab']);
  private flushing = false;
  private initialized = false;
  private netType = 'unknown';
  private flushTimer: ReturnType<typeof setInterval> | null = null;

  init() {
    if (this.initialized) return;
    this.initialized = true;

    NetInfo.fetch()
      .then(s => {
        this.netType = s.type || 'unknown';
      })
      .catch(() => {});

    NetInfo.addEventListener(s => {
      this.netType = s.type || 'unknown';
      if (s.isConnected && this.queue.length > 0) {
        void this.flush();
      }
    });

    if (!appStorage.getBool(FIRST_INSTALL_SENT_KEY, false)) {
      this.track('app_install', {
        install_ts: Date.now(),
      });
      appStorage.setBool(FIRST_INSTALL_SENT_KEY, true);
    }

    this.track('session_start', {
      locale: useI18nStore.getState().lang || 'en',
      active_provider: useProviderStore.getState().activeValue || 'none',
    });

    this.flushTimer = setInterval(() => {
      if (this.queue.length > 0) {
        void this.flush();
      }
    }, FLUSH_INTERVAL_MS);

    AppState.addEventListener('change', state => {
      if (state === 'background' || state === 'inactive') {
        const durSec = Math.max(1, Math.round((Date.now() - this.sessionStartedAt) / 1000));
        this.track('session_end', {
          duration_sec: durSec,
          screens_count: this.screensVisited.size,
          last_screen: this.currentScreen,
        });
        void this.flush();
      } else if (state === 'active') {
        const elapsed = Date.now() - this.sessionStartedAt;
        if (elapsed > 5 * 60 * 1000) {
          this.sessionId = generateUuidV4();
          this.sessionStartedAt = Date.now();
          this.screensVisited = new Set([this.currentScreen]);
          this.track('session_start', {
            locale: useI18nStore.getState().lang || 'en',
            active_provider: useProviderStore.getState().activeValue || 'none',
          });
        }
      }
    });

    setTimeout(() => {
      void this.flush();
    }, 3500);
  }

  trackScreen(screenName: string) {
    if (!screenName || screenName === this.currentScreen) return;
    const prev = this.currentScreen;
    this.currentScreen = screenName;
    this.screensVisited.add(screenName);
    this.track('screen_view', {
      screen: screenName,
      previous_screen: prev,
    });
  }

  track(
    eventName: AnalyticsEventName,
    props?: Record<string, string | number | boolean | null | undefined>,
  ) {
    if (!settingsStorage.isAnalyticsEnabled()) return;

    const cleanProps: Record<string, string | number | boolean> = {};
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v !== undefined && v !== null) {
          cleanProps[k] = typeof v === 'string' ? v.slice(0, 180) : v;
        }
      }
    }

    const evt: AnalyticsEvent = {
      event_id: generateUuidV4(),
      event_name: eventName,
      timestamp: new Date().toISOString(),
      session_id: this.sessionId,
      screen: this.currentScreen,
      props: cleanProps,
    };

    this.queue.push(evt);
    if (this.queue.length > MAX_QUEUE_SIZE) {
      this.queue = this.queue.slice(this.queue.length - MAX_QUEUE_SIZE);
    }
    appStorage.setJson(QUEUE_KEY, this.queue);

    if (this.queue.length >= BATCH_FLUSH_COUNT || eventName === 'app_install') {
      void this.flush();
    }
  }

  async flush() {
    if (this.flushing || this.queue.length === 0) return;
    if (!settingsStorage.isAnalyticsEnabled()) {
      this.queue = [];
      appStorage.setJson(QUEUE_KEY, []);
      return;
    }

    this.flushing = true;
    const batch = this.queue.slice(0, 15);
    try {
      const dev = getDeviceMeta();
      const lang = useI18nStore.getState().lang || 'en';
      const installedCount = useProviderStore.getState().installed.length;

      await axios.post(
        ANALYTICS_ENDPOINT,
        {
          app_id: 'lumeo-mobile',
          install_id: getInstallId(),
          session_id: this.sessionId,
          locale: lang,
          network_type: this.netType,
          installed_providers: installedCount,
          device: dev,
          events: batch,
        },
        {
          timeout: 8000,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
        },
      );

      this.queue = this.queue.slice(batch.length);
      appStorage.setJson(QUEUE_KEY, this.queue);
    } catch {
      // Fail silently and keep buffered events (capped at MAX_QUEUE_SIZE) for next flush
    } finally {
      this.flushing = false;
    }
  }
}

export const appAnalytics = new AppAnalyticsService();
