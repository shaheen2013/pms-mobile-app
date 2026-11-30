import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { BarChart3, Users, Zap } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { OnboardingClipboardIllustration } from "@/features/auth/components/auth-illustrations";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

const SLIDES = [
  {
    title: "Manage Projects, Tasks, and Teams — Anywhere",
    description:
      "A powerful, enterprise-ready project management experience for your business.",
  },
  {
    title: "Collaborate Seamlessly Across Business Units",
    description:
      "Switch between SBUs, review milestones, and keep every stakeholder aligned in real time.",
  },
  {
    title: "Secure Access for Staff and Clients",
    description:
      "Sign in with OTP verification or client access codes tailored to your organization.",
  },
] as const;

const FEATURES = [
  {
    label: "Plan & track work",
    icon: Zap,
    bg: "bg-[#E8F3FF]",
    color: "text-[#1976F3]",
  },
  {
    label: "Collaborate across teams",
    icon: Users,
    bg: "bg-[#E6F9ED]",
    color: "text-[#16A34A]",
  },
  {
    label: "Monitor progress & milestones",
    icon: BarChart3,
    bg: "bg-[#F3ECFF]",
    color: "text-[#7C3AED]",
  },
] as const;

export default function OnboardingScreen() {
  const markOnboardingSeen = useAuthStore((s) => s.markOnboardingSeen);
  const [slideIndex, setSlideIndex] = useState(0);
  const slide = SLIDES[slideIndex];

  function finishOnboarding() {
    markOnboardingSeen();
    router.replace("/sign-in");
  }

  return (
    <SafeAreaView className="flex-1 bg-white">
      <StatusBar style="dark" />
      <ScrollView
        className="flex-1"
        contentContainerClassName="grow"
        showsVerticalScrollIndicator={false}
      >
        <View className="mx-auto w-full max-w-md flex-1 justify-between px-6 pb-8 pt-8 sm:px-8">
          <View className="items-center">
            <OnboardingClipboardIllustration />
            <View
              className="mt-5 flex-row items-center gap-2"
              accessibilityRole="tablist"
              accessibilityLabel="Onboarding slides"
            >
              {SLIDES.map((item, index) => {
                const active = index === slideIndex;
                return (
                  <Pressable
                    key={item.title}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Slide ${index + 1}`}
                    onPress={() => setSlideIndex(index)}
                    className={cn(
                      "h-2 rounded-full transition-all",
                      active ? "w-5 bg-[#1976F3]" : "w-2 bg-[#CBD5E1]",
                    )}
                  />
                );
              })}
            </View>
          </View>

          <View className="mt-8 gap-3">
            <Text
              role="heading"
              aria-level={1}
              className="text-[24px] font-bold leading-[31px] tracking-tight text-[#0F172A]"
            >
              {slide.title}
            </Text>
            <Text className="text-[15px] leading-[22px] text-[#64748B]">
              {slide.description}
            </Text>

            <View className="mt-5 gap-4">
              {FEATURES.map((feature) => (
                <View key={feature.label} className="flex-row items-center gap-3.5">
                  <View
                    className={cn(
                      "size-10 items-center justify-center rounded-full",
                      feature.bg,
                    )}
                  >
                    <Icon as={feature.icon} size={19} className={feature.color} />
                  </View>
                  <Text className="text-[15px] font-medium text-[#1E293B]">
                    {feature.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View className="mt-10 items-center gap-2">
            <Button
              className="h-[52px] w-full rounded-xl bg-[#0B2E5B] active:bg-[#092447] sm:h-[52px]"
              onPress={finishOnboarding}
            >
              <Text className="text-[16px] font-semibold text-white">
                Get Started
              </Text>
            </Button>
            <Button
              variant="ghost"
              className="h-10 px-6"
              onPress={finishOnboarding}
            >
              <Text className="text-[15px] font-medium text-[#64748B]">
                Skip
              </Text>
            </Button>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
