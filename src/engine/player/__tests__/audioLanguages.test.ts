import {
  extractStreamLanguageOptions,
  formatAudioTrackLabel,
  matchesLanguagePref,
} from '../audioLanguages';

describe('audioLanguages helper', () => {
  it('formats Hindi, English, and Tamil ISO codes clearly', () => {
    expect(formatAudioTrackLabel({language: 'hin', title: 'Stereo'}, 0)).toEqual({
      label: 'Hindi (हिन्दी) · Stereo',
      short: 'Hindi',
    });
    expect(formatAudioTrackLabel({language: 'eng'}, 1)).toEqual({
      label: 'English',
      short: 'English',
    });
    expect(formatAudioTrackLabel({language: 'ta'}, 2)).toEqual({
      label: 'Tamil (தமிழ்)',
      short: 'Tamil',
    });
  });

  it('matches language preferences across 2-letter and 3-letter ISO codes', () => {
    expect(matchesLanguagePref({language: 'hin', title: 'Track 2'}, 'hi')).toBe(true);
    expect(matchesLanguagePref({language: 'eng', title: 'Original'}, 'en')).toBe(true);
    expect(matchesLanguagePref({language: 'eng'}, 'hi')).toBe(false);
  });

  it('extracts Hindi and English stream feed options from server labels', () => {
    const opts = extractStreamLanguageOptions([
      {server: 'HubCloud Hindi 1080p', quality: '1080p'},
      {server: 'Filepress English', quality: '720p'},
      {server: 'VCloud Fast', quality: '720p'},
    ]);
    expect(opts).toHaveLength(2);
    expect(opts[0].shortLabel).toBe('Hindi');
    expect(opts[0].streamIndex).toBe(0);
    expect(opts[1].shortLabel).toBe('English');
    expect(opts[1].streamIndex).toBe(1);
  });
});
