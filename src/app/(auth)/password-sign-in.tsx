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
import { useSession } from "@/features/workspace/provider";

export default function PasswordSignInScreen() {
  const { session, setEmail, signIn } = useSession();
  const [email, setValue] = useState(session.email);
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  function submit() {
    const message = validateEmail(email);
    const invalidPassword =
      password.length < 8
        ? "Enter a password with at least 8 characters."
        : null;
    setEmailError(message);
    setPasswordError(invalidPassword);
    if (message || invalidPassword) return;
    setEmail(email);
    signIn("staff");
    router.replace("/workspaces");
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
          <Label htmlFor="password" className="mb-2 text-[13px] font-semibold">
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
