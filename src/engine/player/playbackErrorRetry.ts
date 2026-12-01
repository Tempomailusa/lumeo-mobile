export const PLAYBACK_RETRY_RESET_MS = 60_000;

export type PlaybackErrorAction = 'retry' | 'switch';

export interface PlaybackRetryState {
  stream: unknown;
  loadedAt: number | null;
  retried: boolean;
}

export const NO_PLAYBACK_RETRY: PlaybackRetryState = {
  stream: null,
  loadedAt: null,
  retried: false,
};

export const getPlayerVolumeLevels = (rawLevel: number, maxVolume = 1) => {
  const clamped = Math.max(0, Math.min(maxVolume, Number.isFinite(rawLevel) ? rawLevel : 0.5));
  const system = Math.min(1, clamped);
  const boost = clamped > 1 ? clamped : 1;
  return {level: clamped, system, boost};
};

export function getPlaybackErrorCode(event: unknown): number | null {
  const raw = (event as {error?: {errorCode?: unknown}} | undefined)?.error?.errorCode;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    return null;
  }
  return Number(raw.length > 4 && raw.startsWith('2') ? raw.slice(1) : raw);
}

function isPermanentPlaybackError(code: number | null): boolean {
  if (code === null || code === 4006) {
    return false;
  }
  return (code >= 3000 && code < 5000) || (code >= 6000 && code < 8000);
}

const forStream = (state: PlaybackRetryState, stream: unknown): PlaybackRetryState =>
  state.stream === stream ? state : {...NO_PLAYBACK_RETRY, stream};

export function markPlaybackLoaded(
  state: PlaybackRetryState,
  stream: unknown,
  now: number,
): PlaybackRetryState {
  return {...forStream(state, stream), loadedAt: now};
}

export function decidePlaybackError(
  state: PlaybackRetryState,
  stream: unknown,
  event: unknown,
  now: number,
): {action: PlaybackErrorAction; state: PlaybackRetryState} {
  const current = forStream(state, stream);
  const canRetry =
    current.loadedAt !== null &&
    (!current.retried || now - current.loadedAt >= PLAYBACK_RETRY_RESET_MS) &&
    !isPermanentPlaybackError(getPlaybackErrorCode(event)) &&
    !isContainerParsingError(event);
  if (!canRetry) {
    return {action: 'switch', state: current};
  }
  return {action: 'retry', state: {stream, loadedAt: null, retried: true}};
}

export function getReloadStartMs(position: number, currentStartMs: number | undefined): number {
  const ms = Number.isFinite(position) ? Math.max(1, Math.round(position * 1000)) : 1;
  return ms === currentStartMs ? ms + 1 : ms;
}

export function isContainerParsingError(event: unknown): boolean {
  const error = (
    event as {error?: {errorStackTrace?: string; errorException?: string; cause?: {message?: string}}}
  )?.error;
  const detail = [error?.errorStackTrace, error?.errorException, error?.cause?.message].join(' ');
  const code = getPlaybackErrorCode(event);
  return (
    (code !== null && code >= 3000 && code < 4000) ||
    /No valid varint length mask found|ParserException|MalformedContainer/i.test(detail)
  );
}

export interface PlaybackErrorDetails {
  title: string;
  summary: string;
  codeLabel: string | null;
  isNetwork: boolean;
  rawMessage: string;
}

export function isNetworkPlaybackError(event: unknown): boolean {
  if (isContainerParsingError(event)) {
    return false;
  }
  const code = getPlaybackErrorCode(event);
  if (code !== null) {
    return code >= 2000 && code < 3000;
  }
  const error = (
    event as {error?: {errorString?: string; errorException?: string; cause?: {message?: string}}}
  )?.error;
  const detail = [error?.errorString, error?.errorException, error?.cause?.message]
    .filter(Boolean)
    .join(' ');
  return /network|timeout|timed out|socket|connect|connection|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|http\s*[45]\d\d/i.test(
    detail,
  );
}

export function formatPlaybackErrorDetails(
  event: unknown,
  options?: {
    decoderMode?: string;
    streamTitle?: string;
    exhaustedServers?: boolean;
  },
): PlaybackErrorDetails {
  const error = (
    event as {
      error?: {
        errorCode?: unknown;
        errorString?: unknown;
        errorException?: unknown;
        errorStackTrace?: unknown;
        cause?: {message?: unknown};
      };
    }
  )?.error;
  const code = getPlaybackErrorCode(event);
  const codeLabel =
    typeof error?.errorCode === 'string' && error.errorCode
      ? error.errorCode
      : code !== null
        ? String(code)
        : null;
  const rawMessage = [error?.errorString, error?.errorException, error?.cause?.message]
    .filter(v => typeof v === 'string' && v.trim())
    .join(' · ');
  const isNetwork = isNetworkPlaybackError(event);
  const title = options?.exhaustedServers
    ? 'All servers failed for this episode'
    : isNetwork
      ? 'Stream connection interrupted'
      : isContainerParsingError(event)
        ? 'Unsupported or broken media stream'
        : 'Playback error';
  const hint = isNetwork
    ? 'Check Anti-DPI / DoH in Network Settings, refresh server links, or try another server.'
    : options?.decoderMode === 'hardware'
      ? 'Try switching Decoder (HW/SW) in top bar, another server, or an external player.'
      : 'Try another server, refresh links, or open in an external player.';
  const summary = [options?.streamTitle ? `Server: ${options.streamTitle}` : '', hint]
    .filter(Boolean)
    .join(' · ');

  return {
    title,
    summary,
    codeLabel,
    isNetwork,
    rawMessage: rawMessage || 'Could not initialize media stream',
  };
}
