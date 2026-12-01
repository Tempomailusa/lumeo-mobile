import {
  decidePlaybackError,
  formatPlaybackErrorDetails,
  getPlayerVolumeLevels,
  getReloadStartMs,
  isNetworkPlaybackError,
  markPlaybackLoaded,
  NO_PLAYBACK_RETRY,
} from '../playbackErrorRetry';

describe('playbackErrorRetry & player volume helpers', () => {
  test('splits 0..2 volume range cleanly into system 0..1 and PCM boost 1..2', () => {
    expect(getPlayerVolumeLevels(0.6, 2)).toEqual({level: 0.6, system: 0.6, boost: 1});
    expect(getPlayerVolumeLevels(1.5, 2)).toEqual({level: 1.5, system: 1, boost: 1.5});
    expect(getPlayerVolumeLevels(3.0, 2)).toEqual({level: 2, system: 1, boost: 2});
  });

  test('retries transient network error once at exact position after load, then switches', () => {
    const stream = 'https://cdn.example.com/good-doctor-s01e01.mp4';
    const loaded = markPlaybackLoaded(NO_PLAYBACK_RETRY, stream, 10_000);
    const netErr = {error: {errorCode: '22001', errorString: 'Connection reset'}};
    expect(isNetworkPlaybackError(netErr)).toBe(true);

    const first = decidePlaybackError(loaded, stream, netErr, 15_000);
    expect(first.action).toBe('retry');

    const second = decidePlaybackError(first.state, stream, netErr, 16_000);
    expect(second.action).toBe('switch');
  });

  test('formats actionable error details cleanly', () => {
    const details = formatPlaybackErrorDetails(
      {error: {errorCode: '22004', errorString: 'HTTP 403 Forbidden'}},
      {decoderMode: 'hardware', streamTitle: 'HubCloud 1080p', exhaustedServers: true},
    );
    expect(details.title).toContain('All servers failed');
    expect(details.codeLabel).toBe('22004');
    expect(details.isNetwork).toBe(true);
  });

  test('never collides reloadStartMs with currentStartMs', () => {
    expect(getReloadStartMs(12, 12000)).toBe(12001);
    expect(getReloadStartMs(12, undefined)).toBe(12000);
  });
});
