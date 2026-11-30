import { router, useLocalSearchParams } from "expo-router";
import { LoaderCircle } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { AuthScreen, FieldError } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { AuthHeroIcon } from "@/features/auth/components/auth-illustrations";
import { CodeInput, emptyCode } from "@/features/auth/components/code-input";
import { useCountdown } from "@/features/auth/use-countdown";
import { validateVerificationCode } from "@/features/auth/validation";
import { useAuthStore } from "@/store/use-auth-store";

export default function VerifyEmailScreen() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isResetFlow = mode === "reset";

  const email = useAuthStore((s) => s.email);
  const isLoading = useAuthStore((s) => s.isLoading);
  const apiError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const verifyEmailOtp = useAuthStore((s) => s.verifyEmailOtp);
  const resendEmailOtp = useAuthStore((s) => s.resendEmailOtp);
  const verifyPasswordResetOtp = useAuthStore(
    (s) => s.verifyPasswordResetOtp,
  );
  const requestPasswordReset = useAuthStore((s) => s.requestPasswordReset);

  const [digits, setDigits] = useState(emptyCode);
  const [error, setError] = useState<string | null>(null);
  const { seconds, formatted, restart } = useCountdown(30);

  async function verify() {
    const code = digits.join("");
    const message = validateVerificationCode(code);
    setError(message);
    if (message) return;

    if (isResetFlow) {
      const ok = await verifyPasswordResetOtp(email, code);
      if (ok) {
        router.replace("/set-new-password");
      }
      return;
    }

    const ok = await verifyEmailOtp(code);
    if (ok) {
      router.replace("/workspaces");
    }
  }

  async function handleResend() {
    setDigits(emptyCode());
    setError(null);
    clearError();
    const ok = isResetFlow
      ? await requestPasswordReset(email)
      : await resendEmailOtp();
    if (ok) {
      restart();
    }
  }

  return (
    <AuthScreen back>
      <View className="mt-2 items-center">
        <AuthHeroIcon variant="mail-check" />
        <Text variant="h3" className="text-foreground mt-6 text-center">
          Verify Your Email
        </Text>
        <Text variant="muted" className="mt-2.5 text-center text-base">
          We&apos;ve sent a 6-digit verification code to{"\n"}
          <Text className="text-foreground text-base font-semibold">
            {email || "your workspace email"}
          </Text>
        </Text>
      </View>

      <View className="mt-8">
        <CodeInput
          value={digits}
          onChange={(value) => {
            setDigits(value);
            if (error) setError(null);
            if (apiError) clearError();
          }}
          error={!!(error || apiError)}
        />
        <FieldError message={error ?? apiError} />
      </View>

      <View className="mt-5 items-center">
        <Button
          variant="link"
          disabled={seconds > 0 || isLoading}
          className="h-10 gap-1 px-0 opacity-100"
          onPress={handleResend}
        >
          {seconds > 0 ? (
            <Text variant="muted">
              Resend code in{" "}
              <Text variant="small" className="text-primary font-semibold">
                {formatted}
              </Text>
            </Text>
          ) : (
            <Text variant="small" className="text-primary font-semibold">
              Resend code
            </Text>
          )}
        </Button>
      </View>

      <View className="mt-6">
        <Button
          variant="navy"
          size="lg"
          disabled={isLoading}
          onPress={verify}
        >
          {isLoading ? (
            <View className="animate-spin motion-reduce:animate-none">
              <Icon
                as={LoaderCircle}
                size={20}
                className="text-primary-foreground"
              />
            </View>
          ) : (
            <Text>Verify</Text>
          )}
        </Button>
      </View>
    </AuthScreen>
  );
}
