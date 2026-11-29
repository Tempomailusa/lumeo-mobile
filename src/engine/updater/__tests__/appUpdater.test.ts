jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {expoConfig: {extra: {isPlayStore: false}}},
}));

jest.mock('expo-application', () => ({
  nativeApplicationVersion: '1.0.3',
}));

jest.mock('@dr.pogodin/react-native-fs', () => ({
  CachesDirectoryPath: '/tmp',
  downloadFile: jest.fn(),
  stopDownload: jest.fn(),
  exists: jest.fn(),
  unlink: jest.fn(),
}));

jest.mock('../../storage/mmkv', () => ({
  appStorage: {
    getString: jest.fn(() => ''),
    setString: jest.fn(),
    getNumber: jest.fn(() => 0),
    setNumber: jest.fn(),
  },
}));

import {compareSemver} from '../appUpdater';

describe('compareSemver', () => {
  it('recognizes newer patch, minor, and major versions', () => {
    expect(compareSemver('v1.0.4', '1.0.3')).toBe(1);
    expect(compareSemver('1.1.0', '1.0.9')).toBe(1);
    expect(compareSemver('2.0.0', '1.99.99')).toBe(1);
    expect(compareSemver('v1.10.0', '1.2.0')).toBe(1);
  });

  it('treats equal versions with or without v prefix as 0', () => {
    expect(compareSemver('v1.0.3', '1.0.3')).toBe(0);
    expect(compareSemver('1.0.3', 'v1.0.3')).toBe(0);
    expect(compareSemver('1.0.3-beta', '1.0.3')).toBe(0);
  });

  it('identifies older versions as -1', () => {
    expect(compareSemver('v1.0.2', '1.0.3')).toBe(-1);
    expect(compareSemver('0.9.9', '1.0.0')).toBe(-1);
  });
});
