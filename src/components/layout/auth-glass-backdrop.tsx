import { GlassView } from "expo-glass-effect";
import { View } from "react-native";

export function AuthGlassBackdrop() {
  return (
    <View
      pointerEvents="none"
      className="bg-background absolute inset-0 overflow-hidden"
    >
      {/* Soft ambient pastel orbs for Apple-style depth */}
      <View className="bg-pastel-info/55 absolute -right-24 -top-24 size-72 rounded-full" />
      <View className="bg-pastel-info/70 absolute -bottom-24 -left-20 size-80 rounded-full" />
      <View className="bg-pastel-planning/55 absolute -bottom-20 -right-16 size-80 rounded-full" />
      <View className="bg-pastel-success/30 absolute bottom-6 left-1/3 size-44 rounded-full" />

      {/* Translucent Apple Liquid Glass layer (no opaque white box) */}
      <GlassView
        glassEffectStyle="clear"
        colorScheme="light"
        className="bg-background/25 absolute inset-x-0 bottom-0 h-44 backdrop-blur-2xl"
      />
    </View>
  );
}
