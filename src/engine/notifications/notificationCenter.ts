import notifee, {AndroidImportance, EventType} from '@notifee/react-native';

class NotificationCenter {
  private channelCreated = false;

  async ensureChannel() {
    if (this.channelCreated) return;
    await notifee.createChannel({
      id: 'lumeo_updates',
      name: 'Lumeo Updates & Downloads',
      importance: AndroidImportance.DEFAULT,
    });
    this.channelCreated = true;
  }

  async notifyNewEpisode(showTitle: string, episodeText: string) {
    await this.ensureChannel();
    await notifee.displayNotification({
      title: `New episode: ${showTitle}`,
      body: episodeText,
      android: {
        channelId: 'lumeo_updates',
        pressAction: {id: 'default'},
      },
    });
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
