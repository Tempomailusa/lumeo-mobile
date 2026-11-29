export interface LumeoLanguage {
  code: string;
  name: string;
  nativeName: string;
  tmdbLocale: string;
  isRtl?: boolean;
}

export const SUPPORTED_LANGUAGES: LumeoLanguage[] = [
  {code: 'en', name: 'English', nativeName: 'English', tmdbLocale: 'en-US'},
  {code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', tmdbLocale: 'hi-IN'},
  {code: 'es', name: 'Spanish', nativeName: 'Español', tmdbLocale: 'es-ES'},
  {code: 'fr', name: 'French', nativeName: 'Français', tmdbLocale: 'fr-FR'},
  {code: 'de', name: 'German', nativeName: 'Deutsch', tmdbLocale: 'de-DE'},
  {code: 'pt', name: 'Portuguese', nativeName: 'Português', tmdbLocale: 'pt-BR'},
  {code: 'ru', name: 'Russian', nativeName: 'Русский', tmdbLocale: 'ru-RU'},
  {code: 'ja', name: 'Japanese', nativeName: '日本語', tmdbLocale: 'ja-JP'},
  {code: 'ko', name: 'Korean', nativeName: '한국어', tmdbLocale: 'ko-KR'},
  {code: 'zh', name: 'Chinese (Simplified)', nativeName: '简体中文', tmdbLocale: 'zh-CN'},
  {code: 'ar', name: 'Arabic', nativeName: 'العربية', tmdbLocale: 'ar-SA', isRtl: true},
  {code: 'bn', name: 'Bengali', nativeName: 'বাংলা', tmdbLocale: 'bn-IN'},
  {code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', tmdbLocale: 'ta-IN'},
  {code: 'te', name: 'Telugu', nativeName: 'తెలుగు', tmdbLocale: 'te-IN'},
  {code: 'mr', name: 'Marathi', nativeName: 'मराठी', tmdbLocale: 'mr-IN'},
  {code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', tmdbLocale: 'gu-IN'},
  {code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', tmdbLocale: 'kn-IN'},
  {code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', tmdbLocale: 'ml-IN'},
  {code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', tmdbLocale: 'pa-IN'},
  {code: 'ur', name: 'Urdu', nativeName: 'اردو', tmdbLocale: 'ur-PK', isRtl: true},
  {code: 'tr', name: 'Turkish', nativeName: 'Türkçe', tmdbLocale: 'tr-TR'},
  {code: 'it', name: 'Italian', nativeName: 'Italiano', tmdbLocale: 'it-IT'},
  {code: 'nl', name: 'Dutch', nativeName: 'Nederlands', tmdbLocale: 'nl-NL'},
  {code: 'pl', name: 'Polish', nativeName: 'Polski', tmdbLocale: 'pl-PL'},
  {code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', tmdbLocale: 'id-ID'},
  {code: 'ms', name: 'Malay', nativeName: 'Bahasa Melayu', tmdbLocale: 'ms-MY'},
  {code: 'th', name: 'Thai', nativeName: 'ไทย', tmdbLocale: 'th-TH'},
  {code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', tmdbLocale: 'vi-VN'},
  {code: 'fa', name: 'Persian', nativeName: 'فارسی', tmdbLocale: 'fa-IR', isRtl: true},
  {code: 'uk', name: 'Ukrainian', nativeName: 'Українська', tmdbLocale: 'uk-UA'},
  {code: 'ro', name: 'Romanian', nativeName: 'Română', tmdbLocale: 'ro-RO'},
  {code: 'cs', name: 'Czech', nativeName: 'Čeština', tmdbLocale: 'cs-CZ'},
  {code: 'el', name: 'Greek', nativeName: 'Ελληνικά', tmdbLocale: 'el-GR'},
  {code: 'sv', name: 'Swedish', nativeName: 'Svenska', tmdbLocale: 'sv-SE'},
  {code: 'tl', name: 'Filipino', nativeName: 'Filipino', tmdbLocale: 'tl-PH'},
];

export const getLanguageMeta = (code?: string): LumeoLanguage =>
  SUPPORTED_LANGUAGES.find(l => l.code === code) || SUPPORTED_LANGUAGES[0];
