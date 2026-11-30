import { router } from "expo-router";
import { Mail } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { AuthScreen, FieldError } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { AuthHeroIcon } from "@/features/auth/components/auth-illustrations";
import { validateEmail } from "@/features/auth/validation";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

export default function ResetPasswordScreen() {
  const storedEmail = useAuthStore((s) => s.email);
  const isLoading = useAuthStore((s) => s.isLoading);
  const apiError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const requestPasswordReset = useAuthStore((s) => s.requestPasswordReset);

  const [email, setEmail] = useState(storedEmail);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const message = validateEmail(email);
    setError(message);
    if (message) return;

    const ok = await requestPasswordReset(email);
    if (ok) {
      router.push({ pathname: "/verify-email", params: { mode: "reset" } });
    }
  }

  return (
    <AuthScreen back>
      <View className="mt-2 items-center">
        <AuthHeroIcon variant="lock-question" />
        <Text
          role="heading"
          aria-level={1}
          className="mt-6 text-center text-[24px] font-bold tracking-tight text-[#0F172A]"
        >
          Forgot Password?
        </Text>
        <Text className="mt-2.5 px-2 text-center text-[15px] leading-[22px] text-[#64748B]">
          No worries. Enter your email address and we&apos;ll send you a link to
          reset your password.
        </Text>
      </View>

      <View className="mt-8 gap-4">
        <View>
          <View className="relative justify-center">
            <View
              pointerEvents="none"
              className="absolute left-3.5 z-10 justify-center"
            >
              <Icon as={Mail} size={20} className="text-[#64748B]" />
            </View>
            <Input
              nativeID="reset-email"
              accessibilityLabel="Email address"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                if (error) setError(null);
                if (apiError) clearError();
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              textContentType="emailAddress"
              placeholder="Email address"
              placeholderTextColor="#94A3B8"
              returnKeyType="go"
              onSubmitEditing={submit}
              aria-invalid={!!(error || apiError)}
              className={cn(
                "h-[52px] rounded-xl border-[#E2E8F0] bg-white pl-11 pr-4 text-[15px] text-[#0F172A] shadow-none sm:h-[52px]",
                (error || apiError) && "border-destructive",
              )}
            />
          </View>
          <FieldError message={error ?? apiError} />
        </View>

        <Button
          disabled={isLoading}
          className="mt-1 h-[52px] rounded-xl bg-[#0B2E5B] active:bg-[#092447] sm:h-[52px]"
          onPress={submit}
        >
          {isLoading ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text className="text-[16px] font-semibold text-white">
              Send Reset Link
            </Text>
          )}
        </Button>
      </View>
    </AuthScreen>
  );
}
