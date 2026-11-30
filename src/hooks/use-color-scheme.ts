import { useThemeStore } from "@/store/use-theme-store";

export function useColorScheme() {
  return useThemeStore.getState().colorScheme;
}

export function useAppColorScheme() {
  return useThemeStore((s) => s.colorScheme);
}
