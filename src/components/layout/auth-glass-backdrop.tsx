import { GlassView } from "expo-glass-effect";
import { View } from "react-native";

export function AuthGlassBackdrop() {
  return (
    <View
      pointerEvents="none"
      className="bg-background absolute inset-0 overflow-hidden"
    >
      {/* Subtle ambient pastel depth behind the glass layer */}
      <View className="bg-pastel-info/60 absolute -right-24 -top-24 size-72 rounded-full" />
      <View className="bg-pastel-info/50 absolute -bottom-24 -left-20 size-80 rounded-full" />
      <View className="bg-pastel-planning/45 absolute -bottom-16 -right-16 size-72 rounded-full" />

      {/* Apple Liquid Glass bottom surface (native on supported iOS, frosted token fallback elsewhere) */}
      <GlassView
        glassEffectStyle="regular"
        colorScheme="light"
        className="border-border/50 bg-card/70 absolute inset-x-0 bottom-0 h-36 rounded-t-3xl border-t backdrop-blur-xl"
      />
    </View>
  );
}
