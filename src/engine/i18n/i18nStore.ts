import {useCallback, useEffect, useMemo, useState} from 'react';
import {create} from 'zustand';
import {scheduleWhenIdle} from '../performance/idleWork';
import {appStorage, cacheStorage} from '../storage/mmkv';
import {translateBatchFree} from './autoTranslator';
import {getLanguageMeta} from './languages';
import {GENERATED_LOCALE_BUNDLES} from './generatedLocales';
import {
  BASE_EN_STRINGS,
  type UiKey,
} from './translations';

const LANG_KEY = 'lumeo.i18n.lang';
const AUTO_CONTENT_KEY = 'lumeo.i18n.autoContent';
const AUTO_TITLES_KEY = 'lumeo.i18n.autoTitles';
const UI_BUNDLE_PREFIX = 'lumeo.uiBundle.v2.';

interface I18nState {
  lang: string;
  autoTranslateContent: boolean;
  autoTranslateTitles: boolean;
  uiBundle: Partial<Record<UiKey, string>>;
  translatingUi: boolean;
  setLang: (code: string) => void;
  setAutoTranslateContent: (v: boolean) => void;
  setAutoTranslateTitles: (v: boolean) => void;
}

const loadStoredUiBundle = (code: string): Partial<Record<UiKey, string>> => {
  if (code === 'en') return BASE_EN_STRINGS;
  const cached = cacheStorage.getJson<Partial<Record<UiKey, string>>>(
    `${UI_BUNDLE_PREFIX}${code}`,
  );
  return {
    ...(GENERATED_LOCALE_BUNDLES[code] || {}),
    ...(cached || {}),
  };
};

const initialLang = appStorage.getString(LANG_KEY) || 'en';

export const useI18nStore = create<I18nState>((set, get) => ({
  lang: initialLang,
  autoTranslateContent: appStorage.getBool(AUTO_CONTENT_KEY, true),
  autoTranslateTitles: appStorage.getBool(AUTO_TITLES_KEY, true),
  uiBundle: loadStoredUiBundle(initialLang),
  translatingUi: false,
  setLang: code => {
    appStorage.setString(LANG_KEY, code);
    const local = loadStoredUiBundle(code);
    set({lang: code, uiBundle: local});
    if (code !== 'en') {
      void hydrateUiBundle(code, set, get);
    }
  },
  setAutoTranslateContent: v => {
    appStorage.setBool(AUTO_CONTENT_KEY, v);
    set({autoTranslateContent: v});
  },
  setAutoTranslateTitles: v => {
    appStorage.setBool(AUTO_TITLES_KEY, v);
    set({autoTranslateTitles: v});
  },
}));

const hydrateUiBundle = async (
  code: string,
  set: (partial: Partial<I18nState>) => void,
  get: () => I18nState,
) => {
  if (code === 'en') return;
  const current = loadStoredUiBundle(code);
  const allKeys = Object.keys(BASE_EN_STRINGS) as UiKey[];
  const missingKeys = allKeys.filter(k => !current[k]);
  if (missingKeys.length === 0) return;

  set({translatingUi: true});
  try {
    const texts = missingKeys.map(k => BASE_EN_STRINGS[k]);
    const dict = await translateBatchFree(texts, code);
    const merged: Partial<Record<UiKey, string>> = {...current};
    missingKeys.forEach(k => {
      const orig = BASE_EN_STRINGS[k];
      if (dict[orig] && dict[orig] !== orig) {
        merged[k] = dict[orig];
      }
    });
    cacheStorage.setJson(`${UI_BUNDLE_PREFIX}${code}`, merged);
    if (get().lang === code) {
      set({uiBundle: merged});
    }
  } finally {
    set({translatingUi: false});
  }
};

// Hydrate selected non-English language at app boot cleanly
if (initialLang !== 'en') {
  setTimeout(() => {
    void hydrateUiBundle(
      initialLang,
      useI18nStore.setState,
      useI18nStore.getState,
    );
  }, 400);
}

export const useT = () => {
  const lang = useI18nStore(s => s.lang);
  const uiBundle = useI18nStore(s => s.uiBundle);
  const meta = useMemo(() => getLanguageMeta(lang), [lang]);

  const t = useCallback(
    (key: UiKey, fallback?: string): string => {
      if (lang === 'en') return fallback || BASE_EN_STRINGS[key];
      return uiBundle[key] || fallback || BASE_EN_STRINGS[key];
    },
    [lang, uiBundle],
  );

  return {t, lang, meta};
};

export const useAutoTranslatedText = (
  text?: string,
  mode: 'content' | 'title' = 'content',
): string => {
  const lang = useI18nStore(s => s.lang);
  const enabled = useI18nStore(s =>
    mode === 'title' ? s.autoTranslateTitles : s.autoTranslateContent,
  );
  const [translated, setTranslated] = useState<string>(text || '');

  useEffect(() => {
    const clean = text?.trim() || '';
    if (!clean || lang === 'en' || !enabled) {
      setTranslated(clean);
      return;
    }
    let cancelled = false;
    setTranslated(clean);
    translateBatchFree([clean], lang)
      .then(dict => {
        if (!cancelled && dict[clean]) {
          setTranslated(dict[clean]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [text, lang, enabled]);

  return translated || text || '';
};

const EMPTY_DICT: Record<string, string> = {};

export const useAutoTranslatedMap = (
  texts: string[],
  mode: 'content' | 'title' = 'content',
): Record<string, string> => {
  const lang = useI18nStore(s => s.lang);
  const enabled = useI18nStore(s =>
    mode === 'title' ? s.autoTranslateTitles : s.autoTranslateContent,
  );
  const [dict, setDict] = useState<Record<string, string>>(EMPTY_DICT);

  const stableKey =
    lang === 'en' || !enabled || texts.length === 0
      ? ''
      : texts.filter(Boolean).slice(0, 60).join('|');

  useEffect(() => {
    if (lang === 'en' || !enabled || !stableKey) {
      setDict(prev => (prev === EMPTY_DICT ? prev : EMPTY_DICT));
      return;
    }
    let cancelled = false;
    const cancelIdle = scheduleWhenIdle(() => {
      translateBatchFree(texts.slice(0, 60), lang)
        .then(res => {
          if (!cancelled) setDict(res);
        })
        .catch(() => {});
    }, 60);
    return () => {
      cancelled = true;
      cancelIdle();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, enabled, stableKey]);

  return lang === 'en' || !enabled ? EMPTY_DICT : dict;
};
