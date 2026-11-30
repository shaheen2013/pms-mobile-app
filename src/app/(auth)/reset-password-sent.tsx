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
          className="text-foreground mt-6 text-center text-[24px] font-bold tracking-tight"
        >
          {isComplete ? "Password Reset Complete" : "Password Reset Email Sent"}
        </Text>
        <Text className="text-muted-foreground mt-2.5 text-center text-[15px] leading-[22px]">
          {isComplete
            ? "Your password has been updated for\n"
            : "We've sent a password reset link to\n"}
          <Text className="text-foreground text-[15px] font-semibold">
            {email || "your email address"}
          </Text>
        </Text>
        <Text className="text-muted-foreground mt-4 px-2 text-center text-[14.5px] leading-[21px]">
          {isComplete
            ? "You can now sign in to your workspace with your new password."
            : "Check your inbox and follow the instructions to set a new password."}
        </Text>
      </View>

      <View className="mt-8">
        <Button
          variant="navy"
          size="lg"
          onPress={() => router.replace("/sign-in")}
        >
          <Text>Back to Sign In</Text>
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
