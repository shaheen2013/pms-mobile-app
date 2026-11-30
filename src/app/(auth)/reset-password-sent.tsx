import { router, useLocalSearchParams } from "expo-router";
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
  const { status } = useLocalSearchParams<{ status?: string }>();
  const email = useAuthStore((s) => s.email);
  const isComplete = status === "complete";

  return (
    <AuthScreen back>
      <View className="mt-2 items-center">
        <AuthHeroIcon variant="success-check" />
        <Text
          role="heading"
          aria-level={1}
          className="mt-6 text-center text-[24px] font-bold tracking-tight text-[#0F172A]"
        >
          {isComplete ? "Password Reset Complete" : "Password Reset Email Sent"}
        </Text>
        <Text className="mt-2.5 text-center text-[15px] leading-[22px] text-[#64748B]">
          {isComplete
            ? "Your password has been updated for\n"
            : "We've sent a password reset link to\n"}
          <Text className="text-[15px] font-semibold text-[#0F172A]">
            {email || "your email address"}
          </Text>
        </Text>
        <Text className="mt-4 px-2 text-center text-[14.5px] leading-[21px] text-[#64748B]">
          {isComplete
            ? "You can now sign in to your workspace with your new password."
            : "Check your inbox and follow the instructions to set a new password."}
        </Text>
      </View>

      <View className="mt-8">
        <Button
          className="h-[52px] rounded-xl bg-[#0B2E5B] active:bg-[#092447] sm:h-[52px]"
          onPress={() => router.replace("/sign-in")}
        >
          <Text className="text-[16px] font-semibold text-white">
            Back to Sign In
          </Text>
        </Button>
      </View>

      {!isComplete && (
        <View className="mt-6">
          <InfoCallout
            title="Didn't receive the email?"
            description="Check your spam folder or try again in a few minutes."
          />
        </View>
      )}
    </AuthScreen>
  );
}
