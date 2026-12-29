import {
  cleanReleaseNoise,
  extractBaseSearchTitle,
  isRelevantSearchResult,
  scoreSearchResult,
} from '../searchRelevance';

describe('searchRelevance', () => {
  test('preserves real movie title words like Free, Hindi, English, Full', () => {
    expect(cleanReleaseNoise('Free Guy 2021 1080p WEB-DL')).toBe('free guy 2021');
    expect(scoreSearchResult('Free Guy (2021) Dual Audio', 'Free Guy')).toBeGreaterThan(500);
    expect(scoreSearchResult('Hindi Medium (2017) 720p', 'Hindi Medium')).toBeGreaterThan(500);
    expect(scoreSearchResult('English Vinglish (2012)', 'English Vinglish')).toBeGreaterThan(500);
  });

  test('rejects unrelated homepage/trending garbage returned by broken providers', () => {
    expect(isRelevantSearchResult('Bigg Boss (Season 20) Hindi TV-Show', 'Interstellar')).toBe(false);
    expect(isRelevantSearchResult('Panchayat (Season 5) WEB-DL', 'Avatar')).toBe(false);
    expect(isRelevantSearchResult('Drama Queen (2025)', 'ram')).toBe(false);
    expect(isRelevantSearchResult('Italy Travel Guide', 'it')).toBe(false);
  });

  test('handles compound words and ranks exact titles above partial matches', () => {
    const exact = scoreSearchResult('Spider-Man: No Way Home (2021)', 'Spider Man No Way Home');
    const partial = scoreSearchResult('Spider Man (2002)', 'Spider Man No Way Home');
    expect(exact).toBeGreaterThan(partial);
    expect(scoreSearchResult('Spiderman: Homecoming', 'Spider-Man')).toBeGreaterThan(0);
  });

  test('extractBaseSearchTitle strips Season and Year wrappers for fallback', () => {
    expect(extractBaseSearchTitle('Panchayat Season 5 (2025)')).toBe('Panchayat');
    expect(extractBaseSearchTitle('Mirzapur Part 2')).toBe('Mirzapur');
    expect(extractBaseSearchTitle('Interstellar')).toBe('');
  });
});
