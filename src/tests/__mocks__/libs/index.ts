import './react-native-reanimated';
import './react-native-safe-area-context';

jest.mock('react-native-mmkv', () => ({
  createMMKV: require('react-native-mmkv/lib/createMMKV/createMockMMKV')
    .createMockMMKV,
}));
jest.mock('react-native-webview', () => ({
  WebView: require('react-native').View,
}));
