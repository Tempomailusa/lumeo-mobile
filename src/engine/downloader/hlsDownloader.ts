import * as RNFS from '@dr.pogodin/react-native-fs';
import axios from 'axios';
import {NativeModules} from 'react-native';

export class DownloadPausedError extends Error {
  constructor(message = 'Download paused') {
    super(message);
    this.name = 'DownloadPausedError';
  }
}

interface NativeFileFetcher {
  fetchToFile(
    tag: string,
    url: string,
    path: string,
    headers: Record<string, string>,
  ): Promise<{statusCode: number}>;
  cancelFetches(tag: string): void;
  finalizeHls(
    videoPlaylistPath: string,
    audioPlaylistPath: string | null,
    outputPath: string,
  ): Promise<{duration: number}>;
}

const nativeFetcher = NativeModules.HttpDownloadModule as
  | Partial<NativeFileFetcher>
  | undefined;
const canFetchNatively =
  typeof nativeFetcher?.fetchToFile === 'function' &&
  typeof nativeFetcher?.cancelFetches === 'function';
const canFinalizeHls = typeof nativeFetcher?.finalizeHls === 'function';

interface SegmentInfo {
  duration: number;
  url: string;
  index: number;
  discontinuity: boolean;
  initSegmentUrl?: string;
}

interface M3U8Data {
  segments: SegmentInfo[];
  initSegmentUrl?: string;
  totalDuration: number;
  isLive: boolean;
  mediaSequence?: number;
  audio?: M3U8Data;
}

const tagAttribute = (line: string, name: string): string | undefined => {
  const match = line.match(new RegExp(`[:,]${name}=("([^"]*)"|[^,]*)`));
  return match ? (match[2] ?? match[1]) : undefined;
};

const MAX_SEGMENT_ATTEMPTS = 5;
const SEGMENT_RETRY_BASE_MS = 1000;
const MAX_SEGMENT_RETRY_MS = 16000;

class SegmentHttpError extends Error {
  constructor(readonly status: number) {
    super(`Segment download failed with HTTP status ${status}`);
  }
}

const cancelledDownloads = new Set<string>();
const activeDownloads = new Set<string>();
const pausedDownloads = new Set<string>();
const finalizingDownloads = new Set<string>();
const liveDownloads = new Set<string>();
const completion = new Map<string, Promise<void>>();
const fallbackJobs = new Map<string, Set<number>>();
const playlistRequests = new Map<string, AbortController>();
const retryWaits = new Map<string, Set<() => void>>();

const retrySleep = (id: string, ms: number) =>
  new Promise<void>(resolve => {
    const waits = retryWaits.get(id) || new Set<() => void>();
    retryWaits.set(id, waits);
    const finish = () => {
      clearTimeout(timer);
      waits.delete(finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    waits.add(finish);
  });

const assertRunning = (id: string) => {
  if (cancelledDownloads.has(id)) throw new Error('Download cancelled');
  if (pausedDownloads.has(id)) throw new DownloadPausedError();
};

const stopTransfers = (id: string) => {
  playlistRequests.get(id)?.abort();
  for (const wake of retryWaits.get(id) || []) wake();
  if (canFetchNatively) nativeFetcher!.cancelFetches!(id);
  for (const job of fallbackJobs.get(id) || []) RNFS.stopDownload(job);
};

interface HlsCheckpoint {
  version: 1;
  identity: string;
  finalizedSize?: number;
}

const fileSize = async (path: string): Promise<number> => {
  try {
    return Number((await RNFS.stat(path)).size) || 0;
  } catch {
    return 0;
  }
};

const writeCheckpoint = async (path: string, value: HlsCheckpoint) => {
  await RNFS.writeFile(`${path}.tmp`, JSON.stringify(value), 'utf8');
  await RNFS.moveFile(`${path}.tmp`, path);
};

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const resolveUrl = (targetUrl: string, baseUrl: string): string => {
  try {
    return new URL(targetUrl, baseUrl).toString();
  } catch {
    const base = baseUrl.substring(0, baseUrl.lastIndexOf('/') + 1);
    if (targetUrl.startsWith('http')) return targetUrl;
    if (targetUrl.startsWith('/')) {
      try {
        return `${new URL(baseUrl).origin}${targetUrl}`;
      } catch {
        return base + targetUrl;
      }
    }
    return base + targetUrl;
  }
};

const normalizeHeaders = (
  headers?: Record<string, string>,
): Record<string, string> => {
  const clean: Record<string, string> = {};
  let hasUa = false;
  for (const [k, v] of Object.entries(headers || {})) {
    if (typeof v === 'string' && v.trim()) {
      clean[k] = v;
      if (k.toLowerCase() === 'user-agent') hasUa = true;
    }
  }
  if (!hasUa) clean['User-Agent'] = DEFAULT_USER_AGENT;
  return clean;
};

const parseM3U8Playlist = async (
  url: string,
  headers: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<M3U8Data> => {
  const reqHeaders = normalizeHeaders(headers);
  const response = await axios.get(url, {
    headers: reqHeaders,
    timeout: 15000,
    signal,
  });

  const content =
    typeof response.data === 'string' ? response.data : String(response.data);
  const lines = content.split('\n').map(line => line.trim());

  const segments: SegmentInfo[] = [];
  let initSegmentUrl: string | undefined;
  let totalDuration = 0;
  let isLive = !lines.includes('#EXT-X-ENDLIST');
  const mediaSequence = Number(
    lines.find(line => line.startsWith('#EXT-X-MEDIA-SEQUENCE:'))?.split(':')[1] || 0,
  );
  let segmentIndex = 0;
  let discontinuity = false;

  const hasMasterPlaylist = lines.some(line => line.includes('#EXT-X-STREAM-INF'));
  if (hasMasterPlaylist) {
    let bestQualityUrl: string | null = null;
    let bestAudioGroup: string | undefined;
    let highestBandwidth = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.includes('#EXT-X-STREAM-INF')) {
        const bwMatch = line.match(/BANDWIDTH=(\d+)/);
        const bandwidth = bwMatch ? parseInt(bwMatch[1], 10) : 0;
        let playlistUrl = '';
        for (let j = i + 1; j < lines.length; j++) {
          const candidate = lines[j];
          if (candidate && !candidate.startsWith('#')) {
            playlistUrl = candidate;
            break;
          }
        }
        if (playlistUrl) {
          const resolvedUrl = resolveUrl(playlistUrl, url);
          if (bandwidth > highestBandwidth || !bestQualityUrl) {
            highestBandwidth = bandwidth;
            bestQualityUrl = resolvedUrl;
            bestAudioGroup = tagAttribute(line, 'AUDIO');
          }
        }
      }
    }

    if (!bestQualityUrl) {
      throw new Error('No valid stream found in master playlist');
    }

    const video = await parseM3U8Playlist(bestQualityUrl, headers, signal);
    const renditions = bestAudioGroup
      ? lines.filter(
          candidate =>
            candidate.startsWith('#EXT-X-MEDIA:') &&
            tagAttribute(candidate, 'TYPE') === 'AUDIO' &&
            tagAttribute(candidate, 'GROUP-ID') === bestAudioGroup,
        )
      : [];
    const rendition =
      renditions.find(candidate => tagAttribute(candidate, 'DEFAULT') === 'YES') ||
      renditions.find(candidate => tagAttribute(candidate, 'AUTOSELECT') === 'YES') ||
      renditions[0];
    if (rendition && tagAttribute(rendition, 'URI')) {
      const audioUrl = resolveUrl(tagAttribute(rendition, 'URI')!, url);
      try {
        const audio = await parseM3U8Playlist(audioUrl, headers, signal);
        if (audio.segments.length > 0) video.audio = audio;
      } catch {}
    }
    return video;
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('#EXT-X-ENDLIST')) {
      isLive = false;
    } else if (line === '#EXT-X-DISCONTINUITY') {
      discontinuity = true;
    } else if (line.startsWith('#EXT-X-KEY:')) {
      const method = line.match(/METHOD=([^,\s]+)/)?.[1];
      if (method && method !== 'NONE') {
        throw new Error(`Encrypted HLS (${method}) cannot be downloaded`);
      }
    } else if (line.startsWith('#EXT-X-BYTERANGE')) {
      throw new Error('HLS byte range playlists cannot be downloaded');
    } else if (line.includes('#EXT-X-MAP:')) {
      const uriMatch = line.match(/URI=["']?([^"']+)["']?/);
      if (uriMatch?.[1]) initSegmentUrl = resolveUrl(uriMatch[1], url);
    } else if (line.includes('#EXTINF:')) {
      const durationMatch = line.match(/#EXTINF:([\d.]+)/);
      const duration = durationMatch ? parseFloat(durationMatch[1]) : 0;
      let segmentUrl = '';
      for (let j = i + 1; j < lines.length; j++) {
        const candidate = lines[j];
        if (candidate && !candidate.startsWith('#')) {
          segmentUrl = candidate;
          break;
        }
      }
      if (segmentUrl) {
        segments.push({
          duration,
          url: resolveUrl(segmentUrl, url),
          index: segmentIndex++,
          discontinuity,
          initSegmentUrl,
        });
        totalDuration += duration;
        discontinuity = false;
      }
    }
  }

  return {
    segments,
    initSegmentUrl,
    totalDuration,
    isLive,
    mediaSequence,
  };
};

const downloadSegment = async (
  downloadId: string,
  segmentUrl: string,
  outputPath: string,
  headers: Record<string, string> = {},
): Promise<void> => {
  assertRunning(downloadId);
  const reqHeaders = normalizeHeaders(headers);
  if (canFetchNatively) {
    const {statusCode} = await nativeFetcher!.fetchToFile!(
      downloadId,
      segmentUrl,
      outputPath,
      reqHeaders,
    );
    if (statusCode < 200 || statusCode >= 300) {
      throw new SegmentHttpError(statusCode);
    }
    return;
  }

  const download = RNFS.downloadFile({
    fromUrl: segmentUrl,
    toFile: outputPath,
    headers: reqHeaders,
    background: false,
    discretionary: false,
    cacheable: false,
    progressDivider: 0,
    connectionTimeout: 30000,
    readTimeout: 30000,
  });
  const ids = fallbackJobs.get(downloadId) || new Set<number>();
  fallbackJobs.set(downloadId, ids);
  ids.add(download.jobId);
  let result;
  try {
    result = await download.promise;
  } finally {
    ids.delete(download.jobId);
  }
  if (result.statusCode < 200 || result.statusCode >= 400) {
    if (await RNFS.exists(outputPath)) {
      await RNFS.unlink(outputPath).catch(() => undefined);
    }
    throw new SegmentHttpError(result.statusCode);
  }
};

type DownloadTrack = {
  name: string;
  data: M3U8Data;
  paths: string[];
  initPaths: Map<string, string>;
};

const writeLocalPlaylist = async (track: DownloadTrack, tempDir: string) => {
  const lines = [
    '#EXTM3U',
    '#EXT-X-VERSION:7',
    '#EXT-X-PLAYLIST-TYPE:VOD',
    `#EXT-X-TARGETDURATION:${Math.max(1, Math.ceil(track.data.segments.reduce((m, seg) => Math.max(m, seg.duration), 1)))}`,
    '#EXT-X-MEDIA-SEQUENCE:0',
  ];
  let previousInit: string | undefined;
  for (const segment of track.data.segments) {
    if (segment.discontinuity) lines.push('#EXT-X-DISCONTINUITY');
    if (segment.initSegmentUrl && segment.initSegmentUrl !== previousInit) {
      const initPath = track.initPaths.get(segment.initSegmentUrl)!;
      lines.push(
        `#EXT-X-MAP:URI="${initPath.substring(initPath.lastIndexOf('/') + 1)}"`,
      );
      previousInit = segment.initSegmentUrl;
    }
    lines.push(`#EXTINF:${segment.duration},`);
    const segmentPath = track.paths[segment.index];
    lines.push(segmentPath.substring(segmentPath.lastIndexOf('/') + 1));
  }
  lines.push('#EXT-X-ENDLIST');
  const playlistPath = `${tempDir}/${track.name}.m3u8`;
  await RNFS.writeFile(playlistPath, lines.join('\n') + '\n', 'utf8');
  return playlistPath;
};

export const downloadHlsStream = async ({
  videoUrl,
  downloadId,
  outputPath,
  title,
  tempDirectory,
  headers = {},
  connections = 4,
  onProgress,
  onFinalizing,
}: {
  videoUrl: string;
  downloadId: string;
  outputPath: string;
  title: string;
  tempDirectory?: string;
  headers?: Record<string, string>;
  connections?: number;
  onProgress?: (completedSegments: number, totalSegments: number, approxBytes: number, speedBps: number) => void;
  onFinalizing?: () => void;
}): Promise<{totalBytes: number}> => {
  if (activeDownloads.has(downloadId)) {
    throw new Error('HLS download is already active');
  }
  cancelledDownloads.delete(downloadId);
  pausedDownloads.delete(downloadId);
  let stopped!: () => void;
  completion.set(downloadId, new Promise<void>(resolve => { stopped = resolve; }));
  activeDownloads.add(downloadId);

  const safeFolderTag = downloadId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(-36);
  const tempDir = tempDirectory || `${RNFS.CachesDirectoryPath}/hls_${safeFolderTag}`;

  try {
    assertRunning(downloadId);
    if (!(await RNFS.exists(tempDir))) {
      await RNFS.mkdir(tempDir);
    }

    const controller = new AbortController();
    playlistRequests.set(downloadId, controller);
    const m3u8Data = await parseM3U8Playlist(videoUrl, headers, controller.signal);
    playlistRequests.delete(downloadId);
    assertRunning(downloadId);

    if (m3u8Data.segments.length === 0) {
      throw new Error('No segments found in HLS playlist');
    }
    if (!canFinalizeHls) {
      throw new Error('HLS MP4 finalization is unavailable on this build');
    }

    const audioData = m3u8Data.audio;
    if (m3u8Data.isLive || audioData?.isLive) {
      liveDownloads.add(downloadId);
    }

    const tracks: DownloadTrack[] = [
      {name: 'video', data: m3u8Data, paths: [], initPaths: new Map()},
    ];
    if (audioData) {
      tracks.push({name: 'audio', data: audioData, paths: [], initPaths: new Map()});
    }

    const jobs: {url: string; path: string}[] = [];
    for (const track of tracks) {
      for (const segment of track.data.segments) {
        if (segment.initSegmentUrl && !track.initPaths.has(segment.initSegmentUrl)) {
          const initPath = `${tempDir}/${track.name}_init_${track.initPaths.size}.mp4`;
          track.initPaths.set(segment.initSegmentUrl, initPath);
          jobs.push({url: segment.initSegmentUrl, path: initPath});
        }
        const segmentPath = `${tempDir}/${track.name}_${segment.index}.ts`;
        track.paths.push(segmentPath);
        jobs.push({url: segment.url, path: segmentPath});
      }
    }

    const checkpointPath = `${tempDir}/resume.json`;
    const identity = JSON.stringify({url: videoUrl, video: m3u8Data, audio: audioData});
    let checkpoint: HlsCheckpoint = {version: 1, identity};
    let saved: HlsCheckpoint | undefined;
    try {
      saved = JSON.parse(await RNFS.readFile(checkpointPath, 'utf8'));
    } catch {}
    if (saved?.version === 1 && saved.identity === identity && !m3u8Data.isLive && !audioData?.isLive) {
      checkpoint = saved;
    } else {
      if (await RNFS.exists(tempDir)) await RNFS.unlink(tempDir).catch(() => {});
      await RNFS.mkdir(tempDir);
    }
    await writeCheckpoint(checkpointPath, checkpoint);
    assertRunning(downloadId);

    const muxedPath = `${tempDir}/finalized.mp4`;
    const finalized = Boolean(checkpoint.finalizedSize && (await fileSize(muxedPath)) === checkpoint.finalizedSize);

    let completedJobs = 0;
    let totalAccumulatedBytes = 0;
    const existing = new Map<string, number>();
    try {
      for (const entry of await RNFS.readDir(tempDir)) {
        if (entry.isFile()) existing.set(entry.path, Number(entry.size));
      }
    } catch {}
    const pendingJobs: typeof jobs = [];
    for (const job of jobs) {
      const sz = existing.get(job.path) || 0;
      if (finalized || sz > 0) {
        completedJobs++;
        totalAccumulatedBytes += sz;
      } else {
        pendingJobs.push(job);
      }
    }
    onProgress?.(completedJobs, jobs.length, totalAccumulatedBytes, 0);

    let downloadedSegments = completedJobs;
    let nextJob = 0;
    let workerLimit = Math.max(1, Math.min(Math.max(1, connections), pendingJobs.length));
    let failed = false;
    let firstError: unknown;
    let lastReportAt = Date.now();
    let bytesSinceLastReport = 0;

    const downloadWithRetry = async (url: string, segmentPath: string) => {
      for (let attempt = 1; ; attempt++) {
        try {
          assertRunning(downloadId);
          if (failed) throw firstError;
          const partial = `${segmentPath}.part`;
          await downloadSegment(downloadId, url, partial, headers);
          assertRunning(downloadId);
          const sz = await fileSize(partial);
          if (sz <= 0) throw new Error('Downloaded HLS segment is empty');
          await RNFS.moveFile(partial, segmentPath);
          return sz;
        } catch (error) {
          assertRunning(downloadId);
          if (failed) throw firstError || error;
          const status = error instanceof SegmentHttpError ? error.status : 0;
          const rateLimited = status === 429 || status === 503;
          const permanent = status >= 400 && status < 500 && status !== 408 && !rateLimited;
          if (permanent || attempt >= MAX_SEGMENT_ATTEMPTS) {
            throw error;
          }
          if (rateLimited && workerLimit > 1) workerLimit--;
          await retrySleep(
            downloadId,
            Math.min(SEGMENT_RETRY_BASE_MS * 2 ** (attempt - 1), MAX_SEGMENT_RETRY_MS),
          );
        }
      }
    };

    const runWorker = async (workerIndex: number) => {
      while (workerIndex < workerLimit && !failed) {
        assertRunning(downloadId);
        const job = pendingJobs[nextJob++];
        if (!job) return;
        let segSize = 0;
        try {
          segSize = await downloadWithRetry(job.url, job.path);
        } catch (error) {
          if (!failed) firstError = error;
          failed = true;
          stopTransfers(downloadId);
          throw error;
        }
        downloadedSegments++;
        totalAccumulatedBytes += segSize;
        bytesSinceLastReport += segSize;
        const now = Date.now();
        const elapsedMs = Math.max(100, now - lastReportAt);
        const speedBps = (bytesSinceLastReport * 1000) / elapsedMs;
        if (elapsedMs >= 450 || downloadedSegments === jobs.length) {
          lastReportAt = now;
          bytesSinceLastReport = 0;
          onProgress?.(downloadedSegments, jobs.length, totalAccumulatedBytes, speedBps);
        }
      }
    };

    const results = await Promise.allSettled(
      Array.from({length: workerLimit}, (_, index) => runWorker(index)),
    );
    assertRunning(downloadId);
    const failure = results.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    if (failure) throw firstError || failure.reason;
    if (cancelledDownloads.has(downloadId)) throw new Error('Download cancelled');

    assertRunning(downloadId);
    finalizingDownloads.add(downloadId);
    onFinalizing?.();

    const videoPlaylist = await writeLocalPlaylist(tracks[0], tempDir);
    const audioPlaylist = tracks[1] ? await writeLocalPlaylist(tracks[1], tempDir) : null;
    const finalize = async (audio: string | null) => {
      const result = await nativeFetcher!.finalizeHls!(videoPlaylist, audio, muxedPath);
      if (!Number.isFinite(result.duration) || result.duration <= 0) {
        throw new Error('Finalized HLS file has no valid duration');
      }
    };

    if (!finalized) {
      try {
        await finalize(audioPlaylist);
      } catch (err) {
        if (!audioPlaylist || cancelledDownloads.has(downloadId)) throw err;
        await finalize(null);
      }
    }

    if (cancelledDownloads.has(downloadId)) throw new Error('Download cancelled');
    const outBytes = await fileSize(muxedPath);
    checkpoint.finalizedSize = outBytes;
    await writeCheckpoint(checkpointPath, checkpoint);

    const intermediateFiles = [
      ...tracks.flatMap(track => [...track.paths, ...Array.from(track.initPaths.values())]),
      videoPlaylist,
      ...(audioPlaylist ? [audioPlaylist] : []),
    ];
    for (const file of intermediateFiles) {
      await RNFS.unlink(file).catch(() => undefined);
    }

    const cleanOutput = outputPath.replace(/^file:\/\//, '');
    const outDir = cleanOutput.substring(0, cleanOutput.lastIndexOf('/'));
    if (outDir) await RNFS.mkdir(outDir).catch(() => undefined);
    if (await RNFS.exists(cleanOutput)) {
      await RNFS.unlink(cleanOutput).catch(() => undefined);
    }
    try {
      await RNFS.moveFile(muxedPath, cleanOutput);
    } catch {
      await RNFS.unlink(cleanOutput).catch(() => undefined);
      await RNFS.copyFile(muxedPath, cleanOutput);
    }
    if (await RNFS.exists(tempDir)) {
      await RNFS.unlink(tempDir).catch(() => undefined);
    }

    const finalBytes = await fileSize(cleanOutput);
    return {totalBytes: finalBytes || outBytes};
  } catch (error) {
    if (cancelledDownloads.has(downloadId)) {
      await RNFS.unlink(tempDir).catch(() => undefined);
      await RNFS.unlink(outputPath.replace(/^file:\/\//, '')).catch(() => undefined);
    }
    assertRunning(downloadId);
    throw new Error(
      `HLS download failed for ${title}: ${error instanceof Error ? error.message : String(error)}`,
    );
  } finally {
    if (canFetchNatively) {
      nativeFetcher!.cancelFetches!(downloadId);
    }
    activeDownloads.delete(downloadId);
    cancelledDownloads.delete(downloadId);
    pausedDownloads.delete(downloadId);
    finalizingDownloads.delete(downloadId);
    liveDownloads.delete(downloadId);
    fallbackJobs.delete(downloadId);
    playlistRequests.delete(downloadId);
    retryWaits.delete(downloadId);
    completion.delete(downloadId);
    stopped();
  }
};

export const pauseHlsDownload = async (downloadId: string): Promise<void> => {
  if (!activeDownloads.has(downloadId) || finalizingDownloads.has(downloadId) || liveDownloads.has(downloadId)) {
    return;
  }
  pausedDownloads.add(downloadId);
  stopTransfers(downloadId);
  await completion.get(downloadId);
};

export const cancelHlsDownload = async (downloadId: string): Promise<void> => {
  if (activeDownloads.has(downloadId)) {
    cancelledDownloads.add(downloadId);
    stopTransfers(downloadId);
    await completion.get(downloadId);
  }
};

export const isHlsDownloadActive = (downloadId: string): boolean =>
  activeDownloads.has(downloadId) && !cancelledDownloads.has(downloadId) && !pausedDownloads.has(downloadId);
