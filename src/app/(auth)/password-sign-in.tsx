import { router } from "expo-router";
import { Eye, EyeOff, LockKeyhole } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import {
  AuthHeading,
  AuthScreen,
  FieldError,
} from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Text } from "@/components/ui/text";
import { EmailField } from "@/features/auth/components/email-field";
import { validateEmail } from "@/features/auth/validation";
import { useAuthStore } from "@/store/use-auth-store";

export default function PasswordSignInScreen() {
  const storedEmail = useAuthStore((s) => s.email);
  const loginWithEmail = useAuthStore((s) => s.loginWithEmail);
  const apiError = useAuthStore((s) => s.error);
  const [email, setValue] = useState(storedEmail);
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  async function submit() {
    const message = validateEmail(email);
    const invalidPassword =
      password.length < 8
        ? "Enter a password with at least 8 characters."
        : null;
    setEmailError(message);
    setPasswordError(invalidPassword);
    if (message || invalidPassword) return;
    const ok = await loginWithEmail(email, password);
    if (ok) {
      if (useAuthStore.getState().signedIn) {
        router.replace("/(app)/home");
      } else {
        router.push("/verify-email");
      }
    } else {
      setPasswordError(useAuthStore.getState().error ?? apiError);
    }
  }

  return (
    <AuthScreen back>
      <AuthHeading
        title="Welcome back"
        description="Sign in with your workspace email and password."
        icon={LockKeyhole}
      />
      <View className="mt-8 gap-5">
        <EmailField value={email} onChangeText={setValue} error={emailError} />
        <View>
          <Label htmlFor="password" className="mb-2 text-sm font-semibold">
            Password
          </Label>
          <View className="relative justify-center">
            <Input
              nativeID="password"
              accessibilityLabel="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!visible}
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              placeholder="Enter your password"
              className="h-12 rounded-xl pr-12 text-sm shadow-none sm:h-12"
              returnKeyType="go"
              onSubmitEditing={submit}
              aria-invalid={!!passwordError}
            />
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 size-10"
              accessibilityLabel={visible ? "Hide password" : "Show password"}
              onPress={() => setVisible((value) => !value)}
            >
              <Icon
                as={visible ? EyeOff : Eye}
                size={18}
                className="text-muted-foreground"
              />
            </Button>
          </View>
          <FieldError message={passwordError} />
        </View>
        <Button className="h-12 rounded-xl sm:h-12" onPress={submit}>
          <Text className="font-semibold">Sign in</Text>
        </Button>
      </View>
      <Button
        variant="link"
        className="mt-3"
        onPress={() => router.push("/reset-password")}
      >
        <Text className="text-xs">Forgot password?</Text>
      </Button>
    </AuthScreen>
  );
}
