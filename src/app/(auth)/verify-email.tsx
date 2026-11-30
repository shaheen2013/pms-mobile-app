import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { AuthScreen, FieldError } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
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
        <Text
          role="heading"
          aria-level={1}
          className="mt-6 text-center text-[24px] font-bold tracking-tight text-[#0F172A]"
        >
          Verify Your Email
        </Text>
        <Text className="mt-2.5 text-center text-[15px] leading-[22px] text-[#64748B]">
          We&apos;ve sent a 6-digit verification code to{"\n"}
          <Text className="text-[15px] font-semibold text-[#0F172A]">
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
            <Text className="text-[14px] text-[#64748B]">
              Resend code in{" "}
              <Text className="text-[14px] font-semibold text-[#1976F3]">
                {formatted}
              </Text>
            </Text>
          ) : (
            <Text className="text-[14px] font-semibold text-[#1976F3]">
              Resend code
            </Text>
          )}
        </Button>
      </View>

      <View className="mt-6">
        <Button
          disabled={isLoading}
          className="h-[52px] rounded-xl bg-[#0B2E5B] active:bg-[#092447] sm:h-[52px]"
          onPress={verify}
        >
          {isLoading ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text className="text-[16px] font-semibold text-white">Verify</Text>
          )}
        </Button>
      </View>
    </AuthScreen>
  );
}
