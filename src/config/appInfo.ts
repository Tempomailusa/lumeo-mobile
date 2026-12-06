import Constants from 'expo-constants';
import * as Application from 'expo-application';

export const APP_VERSION = Application.nativeApplicationVersion || '1.0.13';
export const GITHUB_REPO = 'Tempomailusa/lumeo-mobile';
export const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO}`;
export const IS_PLAY_STORE_BUILD = Boolean(Constants.expoConfig?.extra?.isPlayStore);
