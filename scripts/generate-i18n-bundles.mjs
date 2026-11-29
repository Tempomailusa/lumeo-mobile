import axios from 'axios';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const LANGUAGES = [
  'hi', 'es', 'fr', 'de', 'pt', 'ru', 'ja', 'ko', 'zh',
  'ar', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa',
  'ur', 'tr', 'it', 'nl', 'pl', 'id', 'ms', 'th', 'vi',
  'fa', 'uk', 'ro', 'cs', 'el', 'sv', 'tl',
];

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const trFile = fs.readFileSync(path.join(rootDir, 'src/engine/i18n/translations.ts'), 'utf8');
const match = trFile.match(/export const BASE_EN_STRINGS = \{([\s\S]*?)\} as const;/);
if (!match) throw new Error('Could not parse BASE_EN_STRINGS');

const entries = [];
for (const line of match[1].split('\n')) {
  const m = line.match(/^\s*([a-zA-Z0-9_]+):\s*'((?:\\'|[^'])*)',?\s*$/);
  if (m) {
    entries.push([m[1], m[2].replace(/\\'/g, "'")]);
  }
}

console.log(`Loaded ${entries.length} English UI keys. Generating ${LANGUAGES.length} locale bundles...`);

const SEP = '\n@@@\n';

async function translateGtx(q, targetLang) {
  const res = await axios.get('https://translate.googleapis.com/translate_a/single', {
    params: {client: 'gtx', sl: 'en', tl: targetLang, dt: 't', q},
    headers: {'User-Agent': UA},
    timeout: 12000,
  });
  return (res.data?.[0] || []).map(s => s?.[0] || '').join('');
}

async function translateClients5(q, targetLang) {
  const res = await axios.get('https://clients5.google.com/translate_a/t', {
    params: {client: 'dict-chrome-ex', sl: 'en', tl: targetLang, q},
    headers: {'User-Agent': UA},
    timeout: 12000,
  });
  if (Array.isArray(res.data)) {
    const first = res.data[0];
    if (typeof first === 'string') return first;
    if (Array.isArray(first)) return first.join('');
  }
  return '';
}

async function translateMyMemory(q, targetLang) {
  const res = await axios.get('https://api.mymemory.translated.net/get', {
    params: {q, langpair: `en|${targetLang}`},
    headers: {'User-Agent': UA},
    timeout: 10000,
  });
  return res.data?.responseData?.translatedText || '';
}

async function translateChunk(items, targetLang) {
  const q = items.join(SEP);
  let text = '';
  try {
    text = await translateClients5(q, targetLang);
  } catch {}
  if (!text) {
    try {
      text = await translateGtx(q, targetLang);
    } catch {}
  }

  if (text) {
    const parts = text.split(/\s*@@@\s*/);
    if (parts.length === items.length) {
      return parts.map((p, idx) => p.trim() || items[idx]);
    }
  }

  // Fallback individual items cleanly
  const out = [];
  for (const item of items) {
    let val = '';
    try { val = await translateClients5(item, targetLang); } catch {}
    if (!val) {
      try { val = await translateGtx(item, targetLang); } catch {}
    }
    if (!val) {
      try { val = await translateMyMemory(item, targetLang); } catch {}
    }
    out.push((val || item).trim());
    await new Promise(r => setTimeout(r, 80));
  }
  return out;
}

const bundles = {};

for (const lang of LANGUAGES) {
  const dict = {};
  const CHUNK = 24;
  for (let i = 0; i < entries.length; i += CHUNK) {
    const slice = entries.slice(i, i + CHUNK);
    const vals = await translateChunk(
      slice.map(([, v]) => v),
      lang,
    );
    slice.forEach(([k, orig], idx) => {
      dict[k] = vals[idx] || orig;
    });
    await new Promise(r => setTimeout(r, 250));
  }
  bundles[lang] = dict;
  console.log(`  ✓ ${lang}: ${Object.keys(dict).length} keys (sample: ${dict.navSettings} / ${dict.discover})`);
}

const outContent = `// Auto-generated offline UI dictionaries for 35 supported languages.\n// Regenerate via: node scripts/generate-i18n-bundles.mjs\nimport type {UiKey} from './translations';\n\nexport const GENERATED_LOCALE_BUNDLES: Record<string, Record<UiKey, string>> = ${JSON.stringify(bundles, null, 2)} as unknown as Record<string, Record<UiKey, string>>;\n`;

fs.writeFileSync(path.join(rootDir, 'src/engine/i18n/generatedLocales.ts'), outContent, 'utf8');
console.log('Done! Saved src/engine/i18n/generatedLocales.ts');
