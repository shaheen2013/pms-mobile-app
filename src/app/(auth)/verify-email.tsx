import { router } from "expo-router";
import { Mail, Pencil } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import {
  AuthHeading,
  AuthScreen,
  FieldError,
} from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { CodeInput, emptyCode } from "@/features/auth/components/code-input";
import { useCountdown } from "@/features/auth/use-countdown";
import { validateVerificationCode } from "@/features/auth/validation";
import { useSession } from "@/features/workspace/provider";

export default function VerifyEmailScreen() {
  const { session, signIn } = useSession();
  const [digits, setDigits] = useState(emptyCode);
  const [error, setError] = useState<string | null>(null);
  const { seconds, formatted, restart } = useCountdown();

  function verify() {
    const message = validateVerificationCode(digits.join(""));
    setError(message);
    if (message) return;
    signIn("staff");
    router.replace("/workspaces");
  }

  return (
    <AuthScreen back>
      <AuthHeading
        icon={Mail}
        title="Verify your email"
        description={`Enter the 6-digit code for ${session.email || "your workspace email"}.\nOne more step to your workspace.`}
      />
      <View className="mt-9">
        <CodeInput
          value={digits}
          onChange={(value) => {
            setDigits(value);
            setError(null);
          }}
          error={!!error}
        />
        <FieldError message={error} />
      </View>
      <View className="mt-4 items-center">
        <Button
          variant="link"
          disabled={seconds > 0}
          className="h-10 gap-1 px-0 opacity-100"
          onPress={() => {
            setDigits(emptyCode());
            restart();
          }}
        >
          <Text className="text-xs text-muted-foreground">
            Didn’t get the code?
          </Text>
          <Text className="text-xs font-semibold text-primary">
            {seconds > 0 ? `Resend in ${formatted}` : "Resend code"}
          </Text>
        </Button>
      </View>
      <View className="mt-9 gap-3">
        <Button className="h-12 rounded-xl sm:h-12" onPress={verify}>
          <Text className="font-semibold">Verify</Text>
        </Button>
        <Button
          variant="outline"
          className="h-12 gap-2 rounded-xl shadow-none sm:h-12"
          onPress={() => router.replace("/sign-in")}
        >
          <Icon as={Pencil} size={16} />
          <Text className="text-sm font-semibold">Change email</Text>
        </Button>
      </View>
    </AuthScreen>
  );
}
