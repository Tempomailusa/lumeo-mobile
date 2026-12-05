const mockBootHide = jest.fn(() => Promise.resolve());
const mockNativeSplashHide = jest.fn(() => Promise.resolve(true));

jest.mock('react-native-bootsplash', () => ({
  __esModule: true,
  default: {hide: mockBootHide},
}));

describe('bootSplash helper', () => {
  beforeEach(() => {
    jest.resetModules();
    mockBootHide.mockClear();
    mockNativeSplashHide.mockClear();
  });

  it('returns false when AnimatedSplash native module exists but is not installed in MainActivity', () => {
    jest.doMock('react-native', () => ({
      Platform: {OS: 'android'},
      NativeModules: {
        AnimatedSplash: {
          installed: false,
          hide: mockNativeSplashHide,
        },
      },
    }));
    const {hasNativeAnimatedSplash} = require('../bootSplash');
    expect(hasNativeAnimatedSplash()).toBe(false);
  });

  it('returns true only when AnimatedSplash native handoff is explicitly installed on Android', () => {
    jest.doMock('react-native', () => ({
      Platform: {OS: 'android'},
      NativeModules: {
        AnimatedSplash: {
          installed: true,
          hide: mockNativeSplashHide,
        },
      },
    }));
    const {hasNativeAnimatedSplash} = require('../bootSplash');
    expect(hasNativeAnimatedSplash()).toBe(true);
  });

  it('forwards fade flag safely to both BootSplash and AnimatedSplash', async () => {
    jest.doMock('react-native', () => ({
      Platform: {OS: 'android'},
      NativeModules: {
        AnimatedSplash: {
          installed: false,
          hide: mockNativeSplashHide,
        },
      },
    }));
    const {hideBootSplash} = require('../bootSplash');
    await hideBootSplash({fade: false});
    expect(mockBootHide).toHaveBeenCalledWith({fade: false});
    expect(mockNativeSplashHide).toHaveBeenCalledWith(false);
  });
});
