import {NativeModules, Platform} from 'react-native';
import GoogleCast from 'react-native-google-cast';

const {DlnaModule} = NativeModules;

export interface CastDeviceInfo {
  id: string;
  name: string;
  kind: 'chromecast' | 'dlna' | 'webrtc';
}

export const castService = {
  async discoverDlna(): Promise<CastDeviceInfo[]> {
    if (Platform.OS !== 'android' || !DlnaModule?.discoverDevices) return [];
    try {
      const devices = await DlnaModule.discoverDevices();
      return (devices || []).map((d: any) => ({
        id: String(d.id || d.udn || d.location),
        name: String(d.name || d.friendlyName || 'DLNA Device'),
        kind: 'dlna' as const,
      }));
    } catch {
      return [];
    }
  },

  async playOnGoogleCast(params: {
    url: string;
    title: string;
    poster?: string;
    contentType?: string;
  }): Promise<boolean> {
    try {
      const session = await GoogleCast.getSessionManager().getCurrentCastSession();
      const client = session?.client;
      if (!client) {
        await GoogleCast.showCastDialog();
        return false;
      }
      await client.loadMedia({
        mediaInfo: {
          contentUrl: params.url,
          contentType: params.contentType || 'video/mp4',
          metadata: {
            type: 'movie',
            title: params.title,
            images: params.poster ? [{url: params.poster}] : [],
          },
        },
        autoplay: true,
      });
      return true;
    } catch {
      return false;
    }
  },
};
