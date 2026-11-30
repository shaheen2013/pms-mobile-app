import { router } from "expo-router";
import { View } from "react-native";

import { AuthScreen } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import {
  AuthHeroIcon,
  InfoCallout,
} from "@/features/auth/components/auth-illustrations";
import { useAuthStore } from "@/store/use-auth-store";

export default function ResetPasswordSentScreen() {
  const email = useAuthStore((s) => s.email);

  return (
    <AuthScreen back>
      <View className="mt-4 items-center">
        <AuthHeroIcon variant="success-check" />
        <Text
          role="heading"
          aria-level={1}
          className="mt-6 text-center text-[22px] font-bold tracking-tight text-[#0F172A]"
        >
          Password Reset Email Sent
        </Text>
        <Text className="mt-2.5 text-center text-[14px] leading-[21px] text-[#64748B]">
          We&apos;ve sent a password reset link to{"\n"}
          <Text className="text-[14px] font-semibold text-[#0F172A]">
            {email || "your email address"}
          </Text>
        </Text>
        <Text className="mt-4 px-2 text-center text-[13.5px] leading-[20px] text-[#64748B]">
          Check your inbox and follow the instructions to set a new password.
        </Text>
      </View>

      <View className="mt-8">
        <Button
          className="h-12 rounded-xl bg-[#0B2E5B] active:bg-[#092447] sm:h-12"
          onPress={() => router.replace("/sign-in")}
        >
          <Text className="text-[15px] font-semibold text-white">
            Back to Sign In
          </Text>
        </Button>
      </View>

      <View className="mt-6">
        <InfoCallout
          title="Didn't receive the email?"
          description="Check your spam folder or try again in a few minutes."
        />
      </View>
    </AuthScreen>
  );
}
