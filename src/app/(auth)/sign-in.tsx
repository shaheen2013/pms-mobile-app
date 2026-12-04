import { router } from "expo-router";
import { Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { BrandMark } from "@/components/brand/brand-mark";
import { AuthScreen, FieldError } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { IconInput } from "@/features/auth/components/icon-input";
import { validateEmail, validatePassword } from "@/features/auth/validation";
import { useAuthStore } from "@/store/use-auth-store";

export default function SignInScreen() {
  const storedEmail = useAuthStore((s) => s.email);
  const isLoading = useAuthStore((s) => s.isLoading);
  const apiError = useAuthStore((s) => s.error);
  const fieldErrors = useAuthStore((s) => s.fieldErrors);
  const clearError = useAuthStore((s) => s.clearError);
  const loginWithEmail = useAuthStore((s) => s.loginWithEmail);

  const [mode, setMode] = useState<"staff" | "client">("staff");
  const [email, setEmail] = useState(storedEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);

  const localEmailError = emailTouched ? validateEmail(email) : null;
  const localPasswordError =
    mode === "staff" && passwordTouched ? validatePassword(password) : null;

  const apiEmailError =
    fieldErrors?.email?.[0] ?? (mode === "client" ? apiError : null);
  const apiPasswordError =
    fieldErrors?.password?.[0] ??
    (mode === "staff" && !fieldErrors?.email?.[0] ? apiError : null);

  const displayEmailError = localEmailError ?? apiEmailError;
  const displayPasswordError = localPasswordError ?? apiPasswordError;

  async function submit() {
    setEmailTouched(true);
    if (mode === "staff") setPasswordTouched(true);

    const emailMsg = validateEmail(email);
    const passwordMsg = mode === "staff" ? validatePassword(password) : null;
    if (emailMsg || passwordMsg) return;

    const ok = await loginWithEmail(
      email,
      mode === "staff" ? password : undefined,
      mode === "client" ? "client" : undefined,
    );
    if (ok) {
      if (useAuthStore.getState().signedIn) {
        router.replace("/workspaces");
      } else {
        router.push("/verify-email");
      }
    }
  }

  return (
    <AuthScreen className="pt-12">
      <View className="items-center">
        <BrandMark size={64} />
        <Text variant="h3" className="text-foreground mt-5">
          Mediusware PMS
        </Text>
        <Text variant="muted" className="mt-1.5 text-base">
          Sign in to your workspace
        </Text>
      </View>

      <View className="mt-8 gap-4">
        <Tabs
          value={mode}
          onValueChange={(next) => {
            setMode(next === "client" ? "client" : "staff");
            setPasswordTouched(false);
            if (apiError || fieldErrors) clearError();
          }}
        >
          <TabsList className="w-full">
            <TabsTrigger value="staff" className="flex-1">
              <Text>Staff Sign In</Text>
            </TabsTrigger>
            <TabsTrigger value="client" className="flex-1">
              <Text>Client Email OTP</Text>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <View>
          <IconInput
            icon={Mail}
            nativeID="email"
            accessibilityLabel="Email address"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              if (!emailTouched && value.length > 0) setEmailTouched(true);
              if (apiError || fieldErrors) clearError();
            }}
            onBlur={() => setEmailTouched(true)}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            textContentType="emailAddress"
            placeholder="Email address"
            returnKeyType={mode === "staff" ? "next" : "go"}
            onSubmitEditing={mode === "client" ? submit : undefined}
            error={!!displayEmailError}
          />
          <FieldError message={displayEmailError} />
        </View>

        {mode === "staff" && (
          <>
            <View>
              <IconInput
                icon={LockKeyhole}
                nativeID="password"
                accessibilityLabel="Password"
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  if (!passwordTouched && value.length > 0) {
                    setPasswordTouched(true);
                  }
                  if (apiError || fieldErrors) clearError();
                }}
                onBlur={() => setPasswordTouched(true)}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="current-password"
                textContentType="password"
                placeholder="Password"
                returnKeyType="go"
                onSubmitEditing={submit}
                error={!!displayPasswordError}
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
              <FieldError message={displayPasswordError} />
            </View>

            <View className="items-end">
              <Button
                variant="link"
                className="h-8 px-0"
                onPress={() => {
                  clearError();
                  router.push("/reset-password");
                }}
              >
                <Text variant="small" className="text-primary">
                  Forgot password?
                </Text>
              </Button>
            </View>
          </>
        )}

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
            <Text>Sign In</Text>
          )}
        </Button>

        <View className="mt-4 items-center">
          <Button
            variant="link"
            className="h-9 px-2"
            onPress={() => {
              clearError();
              router.push("/client-access");
            }}
          >
            <Text variant="small" className="text-primary">
              Have a client access code?
            </Text>
          </Button>
        </View>
      </View>
    </AuthScreen>
  );
}
