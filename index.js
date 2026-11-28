import {AppRegistry} from 'react-native';
import notifee from '@notifee/react-native';
import LumeoApp from './src/app/LumeoApp';

notifee.onBackgroundEvent(async ({type, detail}) => {
  const {notificationCenter} = require('./src/engine/notifications/notificationCenter');
  await notificationCenter.handleAction({type, detail});
});

notifee.registerForegroundService(async () => new Promise(() => {}));

AppRegistry.registerComponent('main', () => LumeoApp);
