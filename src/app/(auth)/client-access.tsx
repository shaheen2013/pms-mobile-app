import { router } from "expo-router";
import { KeyRound } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { AuthScreen, FieldError } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import {
  AuthHeroIcon,
  InfoCallout,
} from "@/features/auth/components/auth-illustrations";
import { IconInput } from "@/features/auth/components/icon-input";
import { validateClientCode } from "@/features/auth/validation";
import { useAuthStore } from "@/store/use-auth-store";

export default function ClientAccessScreen() {
  const isLoading = useAuthStore((s) => s.isLoading);
  const apiError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const loginWithClientCode = useAuthStore((s) => s.loginWithClientCode);

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const normalized = code.trim().toUpperCase();
    const message = validateClientCode(normalized);
    setError(message);
    if (message) return;

    const ok = await loginWithClientCode(normalized);
    if (ok) {
      router.replace("/workspaces");
    }
  }

  return (
    <AuthScreen back>
      <View className="mt-2 items-center">
        <AuthHeroIcon variant="shield-key" />
        <Text
          role="heading"
          aria-level={1}
          className="mt-6 text-center text-[24px] font-bold tracking-tight text-[#0F172A]"
        >
          Enter Client Access Code
        </Text>
        <Text className="mt-2.5 px-4 text-center text-[15px] leading-[22px] text-[#64748B]">
          Provide the access code from your organization to continue.
        </Text>
      </View>

      <View className="mt-8 gap-4">
        <View>
          <IconInput
            icon={KeyRound}
            nativeID="client-access-code"
            accessibilityLabel="Client access code"
            value={code}
            onChangeText={(value) => {
              setCode(value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
              if (error) setError(null);
              if (apiError) clearError();
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={6}
            placeholder="Client access code"
            returnKeyType="go"
            onSubmitEditing={submit}
            error={!!(error || apiError)}
          />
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
              Continue
            </Text>
          )}
        </Button>
      </View>

      <View className="mt-6">
        <InfoCallout
          title="Where to find this code?"
          description="Your administrator or Mediusware representative can provide your client access code."
        />
      </View>
    </AuthScreen>
  );
}
