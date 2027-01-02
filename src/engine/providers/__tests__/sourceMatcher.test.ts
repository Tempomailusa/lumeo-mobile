import {
  cleanMediaTitle,
  extractSearchIdentity,
  MIN_SWITCH_SOURCE_SCORE,
  sanitizeDisplayTitle,
  scoreSourceMatch,
} from '../sourceMatcher';

describe('sourceMatcher', () => {
  it('rejects unrelated fallback titles for Trinity (Urda, Pun, Uttar, Cult)', () => {
    for (const unrelated of ['Urda', 'Pun', 'Uttar', 'Cult', 'Cult (2024)', 'Uttarayan']) {
      expect(scoreSourceMatch('Trinity', unrelated)).toBeLessThan(MIN_SWITCH_SOURCE_SCORE);
      expect(scoreSourceMatch('Trinity', unrelated)).toBe(0);
    }
  });

  it('rejects loose 1-word bleed into multi-word unrelated titles', () => {
    expect(scoreSourceMatch('Trinity', 'Trinity Seven Days of Magic')).toBeLessThan(
      MIN_SWITCH_SOURCE_SCORE,
    );
    expect(scoreSourceMatch('The Boy', 'Boy Kills World')).toBeLessThan(
      MIN_SWITCH_SOURCE_SCORE,
    );
  });

  it('matches genuine cross-provider variations cleanly', () => {
    expect(scoreSourceMatch('Trinity', 'Trinity (2025) 1080p WEB-DL Hindi Dubbed')).toBeGreaterThanOrEqual(
      MIN_SWITCH_SOURCE_SCORE,
    );
    expect(
      scoreSourceMatch('The Good Doctor', 'Download The Good Doctor (Season 1-7) Dual Audio 1080p'),
    ).toBeGreaterThanOrEqual(MIN_SWITCH_SOURCE_SCORE);
    expect(scoreSourceMatch('Spider-Man', 'Spiderman (2002)', {targetYear: '2002', candidateYear: '2002'})).toBeGreaterThanOrEqual(
      MIN_SWITCH_SOURCE_SCORE,
    );
  });

  it('penalizes sequel mismatch and large year mismatch', () => {
    expect(
      scoreSourceMatch('Dune 2', 'Dune 1', {targetYear: '2024', candidateYear: '2021'}),
    ).toBeLessThan(MIN_SWITCH_SOURCE_SCORE);
  });

  it('cleans noisy release tags into a searchable title identity', () => {
    const id = extractSearchIdentity('[18+] The Good Doctor (2017) Season 1 1080p WEB-DL Dual Audio');
    expect(cleanMediaTitle(id.query)).toBe('The Good Doctor');
    expect(id.year).toBe('2017');
  });

  it('never leaves dangling open parentheses or brackets on titles like Black Doves (', () => {
    expect(cleanMediaTitle('Black Doves (Season 1)')).toBe('Black Doves');
    expect(cleanMediaTitle('Black Doves (Hindi Dubbed)')).toBe('Black Doves');
    expect(cleanMediaTitle('Black Doves (2024 Hindi)')).toBe('Black Doves');
    expect(cleanMediaTitle('Black Doves (')).toBe('Black Doves');
    expect(sanitizeDisplayTitle('Black Doves (')).toBe('Black Doves');
    expect(sanitizeDisplayTitle('Black Doves (2024) [')).toBe('Black Doves (2024)');
  });
});
