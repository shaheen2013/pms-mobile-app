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
import {
  validateConfirmPassword,
  validatePassword,
} from "@/features/auth/validation";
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
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);

  const passwordStrengthError = (pw: string) => {
    const base = validatePassword(pw, 8);
    if (base) return base;
    if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) {
      return "Password must include at least one letter and one number.";
    }
    return null;
  };
  const passwordError = passwordTouched ? passwordStrengthError(password) : null;
  const confirmError = confirmTouched
    ? validateConfirmPassword(password, confirmPassword)
    : null;
  const displayConfirmError = confirmError ?? apiError;

  async function submit() {
    setPasswordTouched(true);
    setConfirmTouched(true);
    const pErr = passwordStrengthError(password);
    const cErr = validateConfirmPassword(password, confirmPassword);
    if (pErr || cErr) return;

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
        <Text variant="h3" className="text-foreground mt-6 text-center">
          Set New Password
        </Text>
        <Text variant="muted" className="mt-2.5 px-2 text-center text-base">
          Create a new password for{"\n"}
          <Text className="text-foreground text-base font-semibold">
            {email || "your account"}
          </Text>
        </Text>
      </View>

      <View className="mt-8 gap-4">
        <View>
          <IconInput
            icon={LockKeyhole}
            nativeID="new-password"
            accessibilityLabel="New password"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              if (!passwordTouched && value.length > 0) {
                setPasswordTouched(true);
              }
              if (apiError) clearError();
            }}
            onBlur={() => setPasswordTouched(true)}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            placeholder="New password"
            returnKeyType="next"
            error={!!passwordError}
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
          <FieldError message={passwordError} />
        </View>

        <View>
          <IconInput
            icon={LockKeyhole}
            nativeID="confirm-password"
            accessibilityLabel="Confirm new password"
            value={confirmPassword}
            onChangeText={(value) => {
              setConfirmPassword(value);
              if (!confirmTouched && value.length > 0) {
                setConfirmTouched(true);
              }
              if (apiError) clearError();
            }}
            onBlur={() => setConfirmTouched(true)}
            secureTextEntry={!showConfirm}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            placeholder="Confirm new password"
            returnKeyType="go"
            onSubmitEditing={submit}
            error={!!displayConfirmError}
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
          <FieldError message={displayConfirmError} />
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
            <Text>Reset Password</Text>
          )}
        </Button>
      </View>
    </AuthScreen>
  );
}
