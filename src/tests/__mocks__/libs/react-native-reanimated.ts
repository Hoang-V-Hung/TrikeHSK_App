import { setUpTests } from 'react-native-reanimated';

jest.mock('react-native-worklets', () =>
  require('react-native-worklets/src/mock'),
);
// Jest has no native CSS event dispatcher.
jest.mock('react-native-reanimated/lib/module/initializers.native', () => ({
  initializeReanimatedModule: jest.fn(),
}));

setUpTests();
