import { router } from "expo-router";
import { Eye, EyeOff, LoaderCircle, LockKeyhole } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { AuthScreen, FieldError } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { AuthHeroIcon } from "@/features/auth/components/auth-illustrations";
import { IconInput } from "@/features/auth/components/icon-input";
import { useAuthStore } from "@/store/use-auth-store";

export default function SetNewPasswordScreen() {
  const email = useAuthStore((s) => s.email);
  const isLoading = useAuthStore((s) => s.isLoading);
  const apiError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const confirmPasswordReset = useAuthStore((s) => s.confirmPasswordReset);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (password.length < 8) {
      setError("Enter a password with at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setError(null);
    const ok = await confirmPasswordReset(email, password);
    if (ok) {
      router.replace({
        pathname: "/reset-password-sent",
        params: { status: "complete" },
      });
    }
  }

  return (
    <AuthScreen back>
      <View className="mt-2 items-center">
        <AuthHeroIcon variant="lock-question" />
        <Text
          role="heading"
          aria-level={1}
          className="text-foreground mt-6 text-center text-[24px] font-bold tracking-tight"
        >
          Set New Password
        </Text>
        <Text className="text-muted-foreground mt-2.5 px-2 text-center text-[15px] leading-[22px]">
          Create a new password for{"\n"}
          <Text className="text-foreground text-[15px] font-semibold">
            {email || "your account"}
          </Text>
        </Text>
      </View>

      <View className="mt-8 gap-4">
        <IconInput
          icon={LockKeyhole}
          nativeID="new-password"
          accessibilityLabel="New password"
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            if (error) setError(null);
            if (apiError) clearError();
          }}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          placeholder="New password"
          returnKeyType="next"
          error={!!(error || apiError)}
          rightElement={
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              accessibilityLabel={
                showPassword ? "Hide password" : "Show password"
              }
              onPress={() => setShowPassword((prev) => !prev)}
            >
              <Icon
                as={showPassword ? EyeOff : Eye}
                size={20}
                className="text-muted-foreground"
              />
            </Button>
          }
        />

        <IconInput
          icon={LockKeyhole}
          nativeID="confirm-password"
          accessibilityLabel="Confirm new password"
          value={confirmPassword}
          onChangeText={(value) => {
            setConfirmPassword(value);
            if (error) setError(null);
            if (apiError) clearError();
          }}
          secureTextEntry={!showConfirm}
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          placeholder="Confirm new password"
          returnKeyType="go"
          onSubmitEditing={submit}
          error={!!(error || apiError)}
          rightElement={
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              accessibilityLabel={
                showConfirm ? "Hide password" : "Show password"
              }
              onPress={() => setShowConfirm((prev) => !prev)}
            >
              <Icon
                as={showConfirm ? EyeOff : Eye}
                size={20}
                className="text-muted-foreground"
              />
            </Button>
          }
        />

        <FieldError message={error ?? apiError} />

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
            <Text>Reset Password</Text>
          )}
        </Button>
      </View>
    </AuthScreen>
  );
}
