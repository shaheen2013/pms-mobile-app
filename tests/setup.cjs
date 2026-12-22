/* global jest */
// Native animation engines do not run inside Jest. Keep actual Reusables
// controls and use the animation libraries' own platform mocks.
require('react-native-gesture-handler/jestSetup');
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
// Reanimated 4.7's mock imports its public index; skip native CSS event
// registration while that index is evaluated in the JS test runtime.
jest.mock('react-native-reanimated/src/initializers', () => ({ initializeReanimatedModule: jest.fn() }));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
