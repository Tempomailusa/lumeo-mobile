import {Platform} from 'react-native';
import Constants from 'expo-constants';

export const isTV =
  Boolean(Platform.isTV) || Boolean(Constants.expoConfig?.extra?.isTV);
