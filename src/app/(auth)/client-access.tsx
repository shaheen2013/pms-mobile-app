import { router } from "expo-router";
import { KeyRound, UsersRound } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import {
  AuthHeading,
  AuthScreen,
  FieldError,
} from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { Text } from "@/components/ui/text";
import { CodeInput, emptyCode } from "@/features/auth/components/code-input";
import { validateClientCode } from "@/features/auth/validation";
import { useSession } from "@/features/workspace/provider";

export default function ClientAccessScreen() {
  const { signIn } = useSession();
  const [digits, setDigits] = useState(emptyCode);
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const message = validateClientCode(digits.join(""));
    setError(message);
    if (message) return;
    signIn("client");
    router.replace("/workspaces");
  }

  return (
    <AuthScreen back>
      <AuthHeading
        icon={KeyRound}
        tone="green"
        title="Client access"
        description="Enter the client access code provided by your project team to view your workspace."
      />
      <View className="mt-8">
        <Label className="mb-3 text-[13px] font-semibold">Access code</Label>
        <CodeInput
          value={digits}
          mode="alphanumeric"
          onChange={(value) => {
            setDigits(value);
            setError(null);
          }}
          error={!!error}
        />
        <FieldError message={error} />
      </View>
      <View className="mt-12 gap-3">
        <Button className="h-12 rounded-xl sm:h-12" onPress={submit}>
          <Text className="font-semibold">Continue</Text>
        </Button>
        <Button
          variant="outline"
          className="h-12 gap-2 rounded-xl shadow-none sm:h-12"
          onPress={() => router.replace("/sign-in")}
        >
          <Icon as={UsersRound} size={17} />
          <Text className="text-sm font-semibold">Back to staff sign in</Text>
        </Button>
      </View>
    </AuthScreen>
  );
}
