import { expect, jest, test } from '@jest/globals';
import { Appearance, Platform } from 'react-native';
import { applyDefaultAppearance, DEFAULT_COLOR_SCHEME } from '@/lib/appearance';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemeStore } from '@/store/use-theme-store';

test('the native platform preset is Android or iOS', () => {
  expect(['android', 'ios']).toContain(Platform.OS);
});
test('cold start overrides a dark system appearance with light', () => {
  const setter = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  const getter = jest.spyOn(Appearance, 'getColorScheme').mockReturnValue('dark');
  applyDefaultAppearance();
  expect(setter).toHaveBeenCalledWith('light');
  expect(DEFAULT_COLOR_SCHEME).toBe('light');
  // The app theme remains light even before an OS appearance notification.
  expect(useColorScheme()).toBe('light');
  setter.mockRestore(); getter.mockRestore();
});

test('theme store toggles between light and dark mode', () => {
  const setter = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  useThemeStore.getState().setColorScheme('light');
  expect(useColorScheme()).toBe('light');
  useThemeStore.getState().toggleColorScheme();
  expect(useColorScheme()).toBe('dark');
  expect(setter).toHaveBeenLastCalledWith('dark');
  useThemeStore.getState().toggleColorScheme();
  expect(useColorScheme()).toBe('light');
  expect(setter).toHaveBeenLastCalledWith('light');
  setter.mockRestore();
});
