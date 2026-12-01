import {NativeModules, Platform} from 'react-native';
import notifee, {
  AndroidForegroundServiceType,
  AndroidImportance,
  EventType,
} from '@notifee/react-native';

export interface DownloadNotificationItem {
  id: string;
  title: string;
  seriesTitle?: string;
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBps: number;
  status: string;
}

const DOWNLOAD_FG_ID = 'lumeo-download-fg';
const UPDATES_CHANNEL_ID = 'lumeo_updates';
const DOWNLOADS_CHANNEL_ID = 'lumeo_downloads';

function formatMb(bytes: number): string {
  return (Math.max(0, bytes) / (1024 * 1024)).toFixed(1);
}

class NotificationCenter {
  private channelsCreated = false;
  private fgActive = false;
  private lastFgUpdateAt = 0;

  async ensureChannel() {
    if (this.channelReady()) return;
    await notifee.createChannel({
      id: UPDATES_CHANNEL_ID,
      name: 'Lumeo Updates & Alerts',
      importance: AndroidImportance.DEFAULT,
    });
    await notifee.createChannel({
      id: DOWNLOADS_CHANNEL_ID,
      name: 'Offline Downloads',
      importance: AndroidImportance.LOW,
    });
    this.channelsCreated = true;
  }

  private channelReady() {
    return this.channelsCreated;
  }

  async syncDownloadForeground(items: DownloadNotificationItem[]) {
    // On Android, native HttpDownloadModule drives DownloadForegroundService
    // directly with API 36 dataSync ForegroundService notifications.
    if (Platform.OS === 'android' && NativeModules.HttpDownloadModule) {
      return;
    }

    try {
      await this.ensureChannel();
      const active = items.filter(i => i.status === 'downloading');
      const queuedCount = items.filter(i => i.status === 'queued').length;

      if (active.length === 0) {
        if (this.fgActive) {
          this.fgActive = false;
          this.lastFgUpdateAt = 0;
          await notifee.stopForegroundService().catch(() => {});
          await notifee.cancelNotification(DOWNLOAD_FG_ID).catch(() => {});
        }
        return;
      }

      const now = Date.now();
      if (this.fgActive && now - this.lastFgUpdateAt < 900) {
        return;
      }
      this.lastFgUpdateAt = now;
      this.fgActive = true;

      const primary = active[0];
      const titleText = primary.seriesTitle || primary.title || 'Offline video';
      const extraCount = active.length - 1 + queuedCount;
      const pct = Math.min(100, Math.max(0, Math.round(primary.progress || 0)));
      const speedMbps = (Math.max(0, primary.speedBps || 0) / (1024 * 1024)).toFixed(1);

      let body = 'Preparing offline download...';
      if (primary.totalBytes > 0) {
        body = `${pct}% · ${formatMb(primary.downloadedBytes)} / ${formatMb(primary.totalBytes)} MB`;
        if (primary.speedBps > 0) body += ` · ${speedMbps} MB/s`;
      } else if (primary.downloadedBytes > 0) {
        body = `${formatMb(primary.downloadedBytes)} MB downloaded`;
      }
      if (extraCount > 0) {
        body += ` (+${extraCount} more)`;
      }

      await notifee.displayNotification({
        id: DOWNLOAD_FG_ID,
        title: `Downloading: ${titleText}`,
        body,
        android: {
          channelId: DOWNLOADS_CHANNEL_ID,
          smallIcon: 'ic_lumeo_notif',
          asForegroundService: true,
          foregroundServiceTypes: [
            AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
          ],
          ongoing: true,
          onlyAlertOnce: true,
          autoCancel: false,
          color: '#F59E0B',
          progress:
            primary.totalBytes > 0
              ? {max: 100, current: pct, indeterminate: false}
              : {indeterminate: true},
          pressAction: {id: 'default'},
        },
      });
    } catch {}
  }

  async notifyDownloadComplete(title: string) {
    try {
      await this.ensureChannel();
      await notifee.displayNotification({
        title: 'Download complete',
        body: `${title} is ready for offline playback`,
        android: {
          channelId: UPDATES_CHANNEL_ID,
          smallIcon: 'ic_lumeo_notif',
          autoCancel: true,
          color: '#F59E0B',
          pressAction: {id: 'default'},
        },
      });
    } catch {}
  }

  async notifyNewEpisode(showTitle: string, episodeText: string) {
    await this.ensureChannel();
    await notifee.displayNotification({
      title: `New episode: ${showTitle}`,
      body: episodeText,
      android: {
        channelId: UPDATES_CHANNEL_ID,
        smallIcon: 'ic_lumeo_notif',
        pressAction: {id: 'default'},
      },
    });
  }

  async notifySystem(title: string, body: string) {
    try {
      await this.ensureChannel();
      await notifee.displayNotification({
        title,
        body,
        android: {
          channelId: UPDATES_CHANNEL_ID,
          smallIcon: 'ic_lumeo_notif',
          autoCancel: true,
          color: '#F59E0B',
          pressAction: {id: 'default'},
        },
      });
    } catch {}
  }

  async handleAction({type, detail}: {type: EventType; detail: any}) {
    if (type === EventType.ACTION_PRESS && detail?.pressAction?.id === 'dismiss') {
      if (detail?.notification?.id) {
        await notifee.cancelNotification(detail.notification.id);
      }
    }
  }
}

export const notificationCenter = new NotificationCenter();
