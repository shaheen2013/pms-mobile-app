import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  BarChart3,
  KeyRound,
  Layers,
  ShieldCheck,
  Users,
  Zap,
} from "lucide-react-native";
import { useRef, useState, type ComponentRef } from "react";
import {
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AuthGlassBackdrop } from "@/components/layout/auth-glass-backdrop";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { OnboardingClipboardIllustration } from "@/features/auth/components/auth-illustrations";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

const SLIDES = [
  {
    title: "Manage Projects, Tasks, and Teams — Anywhere",
    description:
      "A powerful, enterprise-ready project management experience for your business.",
    features: [
      {
        label: "Plan & track work",
        icon: Zap,
        bg: "bg-pastel-info",
        color: "text-primary",
      },
      {
        label: "Collaborate across teams",
        icon: Users,
        bg: "bg-pastel-success",
        color: "text-success",
      },
      {
        label: "Monitor progress & milestones",
        icon: BarChart3,
        bg: "bg-pastel-planning",
        color: "text-planning",
      },
    ],
  },
  {
    title: "Collaborate Seamlessly Across Business Units",
    description:
      "Switch between SBUs, review milestones, and keep every stakeholder aligned in real time.",
    features: [
      {
        label: "Switch business units in one tap",
        icon: Layers,
        bg: "bg-pastel-info",
        color: "text-primary",
      },
      {
        label: "Keep teams and clients in sync",
        icon: Users,
        bg: "bg-pastel-success",
        color: "text-success",
      },
      {
        label: "Track delivery milestones clearly",
        icon: BarChart3,
        bg: "bg-pastel-planning",
        color: "text-planning",
      },
    ],
  },
  {
    title: "Secure Access for Staff and Clients",
    description:
      "Sign in with OTP verification or client access codes tailored to your organization.",
    features: [
      {
        label: "Email & 6-digit OTP verification",
        icon: ShieldCheck,
        bg: "bg-pastel-info",
        color: "text-primary",
      },
      {
        label: "Dedicated client access codes",
        icon: KeyRound,
        bg: "bg-pastel-success",
        color: "text-success",
      },
      {
        label: "Fast, protected workspace sessions",
        icon: Zap,
        bg: "bg-pastel-planning",
        color: "text-planning",
      },
    ],
  },
] as const;

export default function OnboardingScreen() {
  const markOnboardingSeen = useAuthStore((s) => s.markOnboardingSeen);
  const [slideIndex, setSlideIndex] = useState(0);
  const pagerRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const { width: windowWidth } = useWindowDimensions();
  const pageWidth = Math.min(windowWidth, 448);

  function goToSlide(index: number) {
    setSlideIndex(index);
    pagerRef.current?.scrollTo({ x: index * pageWidth, animated: true });
  }

  function handleMomentumEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    if (pageWidth <= 0) return;
    const nextIndex = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, nextIndex));
    if (clamped !== slideIndex) {
      setSlideIndex(clamped);
    }
  }

  function finishOnboarding() {
    markOnboardingSeen();
    router.replace("/sign-in");
  }

  return (
    <SafeAreaView className="bg-background relative flex-1">
      <AuthGlassBackdrop />
      <StatusBar style="auto" />
      <ScrollView
        className="flex-1"
        contentContainerClassName="grow"
        showsVerticalScrollIndicator={false}
      >
        <View className="mx-auto w-full max-w-md flex-1 justify-between pb-8 pt-6">
          <View className="items-end px-6 sm:px-8">
            <ThemeToggle />
          </View>

          <View className="flex-1 justify-center">
            <ScrollView
              ref={pagerRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={handleMomentumEnd}
              scrollEventThrottle={16}
            >
              {SLIDES.map((slide, index) => (
                <View
                  key={slide.title}
                  style={{ width: pageWidth }}
                  className="px-6 sm:px-8"
                >
                  <View className="items-center">
                    <OnboardingClipboardIllustration slideIndex={index} />
                  </View>

                  <View className="mt-10 gap-3">
                    <Text variant="h3" className="text-foreground">
                      {slide.title}
                    </Text>
                    <Text variant="muted" className="text-base">
                      {slide.description}
                    </Text>

                    <View className="mt-5 gap-4">
                      {slide.features.map((feature) => (
                        <View
                          key={feature.label}
                          className="flex-row items-center gap-3.5"
                        >
                          <View
                            className={cn(
                              "size-10 items-center justify-center rounded-full",
                              feature.bg,
                            )}
                          >
                            <Icon
                              as={feature.icon}
                              size={19}
                              className={feature.color}
                            />
                          </View>
                          <Text className="text-foreground text-base font-medium">
                            {feature.label}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                </View>
              ))}
            </ScrollView>

            <View
              className="mt-6 flex-row items-center justify-center gap-2"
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
                    onPress={() => goToSlide(index)}
                    className={cn(
                      "h-2 rounded-full transition-all",
                      active ? "bg-primary w-5" : "bg-border w-2",
                    )}
                  />
                );
              })}
            </View>
          </View>

          <View className="mt-8 items-center gap-2 px-6 sm:px-8">
            <Button
              variant="navy"
              size="lg"
              className="w-full"
              onPress={finishOnboarding}
            >
              <Text>Get Started</Text>
            </Button>
            <Button
              variant="ghost"
              className="h-10 px-6"
              onPress={finishOnboarding}
            >
              <Text variant="small" className="text-muted-foreground">
                Skip
              </Text>
            </Button>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
