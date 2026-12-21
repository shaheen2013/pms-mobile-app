import { router } from "expo-router";
import { LoaderCircle, Mail } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { AuthScreen, FieldError } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { AuthHeroIcon } from "@/features/auth/components/auth-illustrations";
import { IconInput } from "@/features/auth/components/icon-input";
import { validateEmail } from "@/features/auth/validation";
import { useAuthStore } from "@/store/use-auth-store";

export default function ResetPasswordScreen() {
  const storedEmail = useAuthStore((s) => s.email);
  const isLoading = useAuthStore((s) => s.isLoading);
  const apiError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const requestPasswordReset = useAuthStore((s) => s.requestPasswordReset);

  const [email, setEmail] = useState(storedEmail);
  const [touched, setTouched] = useState(false);

  const localError = touched ? validateEmail(email) : null;
  const displayError = localError ?? apiError;

  async function submit() {
    setTouched(true);
    const message = validateEmail(email);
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
        <Text variant="h3" className="text-foreground mt-6 text-center">
          Forgot Password?
        </Text>
        <Text variant="muted" className="mt-2.5 px-2 text-center text-base">
          No worries. Enter your email address and we&apos;ll send you a
          6-digit verification code to reset your password.
        </Text>
      </View>

      <View className="mt-8 gap-4">
        <View>
          <IconInput
            icon={Mail}
            nativeID="reset-email"
            accessibilityLabel="Email address"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              if (!touched && value.length > 0) setTouched(true);
              if (apiError) clearError();
            }}
            onBlur={() => setTouched(true)}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            textContentType="emailAddress"
            placeholder="Email address"
            returnKeyType="go"
            onSubmitEditing={submit}
            error={!!displayError}
          />
          <FieldError message={displayError} />
        </View>

        <Button
          variant="navy"
          size="lg"
          disabled={isLoading}
          className="mt-1"
          onPress={submit}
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
            <Text>Send Reset Code</Text>
          )}
        </Button>
      </View>
    </AuthScreen>
  );
}
