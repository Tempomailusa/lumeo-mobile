import {buildCleanVideoFilename} from '../mediaPermissions';

describe('buildCleanVideoFilename', () => {
  it('formats movie filenames cleanly without timestamps or illegal characters', () => {
    expect(buildCleanVideoFilename('Panchayat: Season 5?', undefined, '1080p', 'mp4')).toBe(
      'Panchayat Season 5 (1080p).mp4',
    );
  });

  it('includes series prefix and preserves mkv container extension', () => {
    expect(buildCleanVideoFilename('Episode 1', 'Dark', 'HD', 'mkv')).toBe(
      'Dark - Episode 1.mkv',
    );
  });
});
