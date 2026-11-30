import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

function subscribe(onChange: () => void) {
  const subscription = Appearance.addChangeListener(onChange);
  return () => subscription.remove();
}

function getSnapshot() {
  return Appearance.getColorScheme();
}

function getServerSnapshot() {
  return 'light' as const;
}

export function useColorScheme() {
  // Keep server rendering and hydration consistent before reading the system preference.
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
