import { router } from "expo-router";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { BrandMark } from "@/components/brand/brand-mark";
import { AuthScreen, FieldError } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { validateEmail } from "@/features/auth/validation";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

export default function SignInScreen() {
  const storedEmail = useAuthStore((s) => s.email);
  const isLoading = useAuthStore((s) => s.isLoading);
  const apiError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const loginWithEmail = useAuthStore((s) => s.loginWithEmail);

  const [email, setEmail] = useState(storedEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  async function submit() {
    const emailMsg = validateEmail(email);
    setEmailError(emailMsg);
    if (emailMsg) return;

    const ok = await loginWithEmail(email, password || undefined);
    if (ok) {
      router.push("/verify-email");
    }
  }

  return (
    <AuthScreen className="pt-12">
      <View className="items-center">
        <BrandMark size={64} />
        <Text
          role="heading"
          aria-level={1}
          className="mt-5 text-[24px] font-bold tracking-tight text-[#0F172A]"
        >
          Mediusware PMS
        </Text>
        <Text className="mt-1.5 text-[15px] text-[#64748B]">
          Sign in to your workspace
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
              nativeID="email"
              accessibilityLabel="Email address"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                if (emailError) setEmailError(null);
                if (apiError) clearError();
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              textContentType="emailAddress"
              placeholder="Email address"
              placeholderTextColor="#94A3B8"
              returnKeyType="next"
              aria-invalid={!!emailError}
              className={cn(
                "h-[52px] rounded-xl border-[#E2E8F0] bg-white pl-11 pr-4 text-[15px] text-[#0F172A] shadow-none sm:h-[52px]",
                emailError && "border-destructive",
              )}
            />
          </View>
          <FieldError message={emailError} />
        </View>

        <View>
          <View className="relative justify-center">
            <View
              pointerEvents="none"
              className="absolute left-3.5 z-10 justify-center"
            >
              <Icon as={LockKeyhole} size={20} className="text-[#64748B]" />
            </View>
            <Input
              nativeID="password"
              accessibilityLabel="Password"
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                if (apiError) clearError();
              }}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              placeholder="Password"
              placeholderTextColor="#94A3B8"
              returnKeyType="go"
              onSubmitEditing={submit}
              className="h-[52px] rounded-xl border-[#E2E8F0] bg-white pl-11 pr-12 text-[15px] text-[#0F172A] shadow-none sm:h-[52px]"
            />
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 size-10"
              accessibilityLabel={showPassword ? "Hide password" : "Show password"}
              onPress={() => setShowPassword((prev) => !prev)}
            >
              <Icon
                as={showPassword ? EyeOff : Eye}
                size={20}
                className="text-[#64748B]"
              />
            </Button>
          </View>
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
            <Text className="text-[14px] font-medium text-[#1976F3]">
              Forgot password?
            </Text>
          </Button>
        </View>

        <FieldError message={apiError} />

        <Button
          disabled={isLoading}
          className="mt-1 h-[52px] rounded-xl bg-[#0B2E5B] active:bg-[#092447] sm:h-[52px]"
          onPress={submit}
        >
          {isLoading ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text className="text-[16px] font-semibold text-white">
              Sign In
            </Text>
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
            <Text className="text-[14px] font-medium text-[#1976F3]">
              Have a client access code?
            </Text>
          </Button>
        </View>
      </View>
    </AuthScreen>
  );
}
