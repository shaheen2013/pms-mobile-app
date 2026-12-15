import { expect, jest, test } from '@jest/globals';
import * as SystemUI from 'expo-system-ui';
import { Appearance, Platform } from 'react-native';
import { colorScheme as cssColorScheme } from 'react-native-css';
import appConfig from '../../app.json';
import { applyDefaultAppearance, DEFAULT_COLOR_SCHEME } from '@/lib/appearance';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { THEME } from '@/lib/theme';
import { useThemeStore } from '@/store/use-theme-store';

test('the native platform preset is Android or iOS and app config permits automatic interface style', () => {
  expect(['android', 'ios']).toContain(Platform.OS);
  expect(appConfig.expo.userInterfaceStyle).toBe('automatic');
});

test('cold start overrides a dark system appearance with light', () => {
  const setter = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  const getter = jest.spyOn(Appearance, 'getColorScheme').mockReturnValue('dark');
  applyDefaultAppearance();
  expect(setter).toHaveBeenCalledWith('light');
  expect(DEFAULT_COLOR_SCHEME).toBe('light');
  // The app theme remains light even before an OS appearance notification.
  expect(useColorScheme()).toBe('light');
  expect(cssColorScheme.get()).toBe('light');
  setter.mockRestore(); getter.mockRestore();
});

test('theme tokens distinguish dark header surface from CTA brand navy', () => {
  expect(THEME.light.headerSurface).toBe(THEME.light.brandNavy);
  expect(THEME.dark.headerSurface).toBe('#0D1322');
  expect(THEME.dark.headerSurface).not.toBe(THEME.dark.brandNavy);
});

test('theme store toggles between light and dark mode and syncs NativeWind CSS + SystemUI', () => {
  const setter = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  const sysBgSpy = jest
    .spyOn(SystemUI, 'setBackgroundColorAsync')
    .mockResolvedValue(undefined);

  useThemeStore.getState().setColorScheme('light');
  expect(useColorScheme()).toBe('light');
  expect(cssColorScheme.get()).toBe('light');
  expect(sysBgSpy).toHaveBeenLastCalledWith(THEME.light.background);

  useThemeStore.getState().toggleColorScheme();
  expect(useColorScheme()).toBe('dark');
  expect(setter).toHaveBeenLastCalledWith('dark');
  expect(cssColorScheme.get()).toBe('dark');
  expect(sysBgSpy).toHaveBeenLastCalledWith(THEME.dark.background);

  useThemeStore.getState().toggleColorScheme();
  expect(useColorScheme()).toBe('light');
  expect(setter).toHaveBeenLastCalledWith('light');
  expect(cssColorScheme.get()).toBe('light');
  expect(sysBgSpy).toHaveBeenLastCalledWith(THEME.light.background);

  setter.mockRestore();
  sysBgSpy.mockRestore();
});
