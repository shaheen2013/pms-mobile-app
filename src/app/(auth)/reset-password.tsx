import { router } from "expo-router";
import { CheckCheck, Mail } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { AuthHeading, AuthScreen } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { EmailField } from "@/features/auth/components/email-field";
import { validateEmail } from "@/features/auth/validation";
import { useSession } from "@/features/workspace/provider";

export default function ResetPasswordScreen() {
  const { session, setEmail } = useSession();
  const [email, setValue] = useState(session.email);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  function submit() {
    const message = validateEmail(email);
    setError(message);
    if (message) return;
    setEmail(email);
    setSubmitted(true);
  }

  return (
    <AuthScreen back>
      <AuthHeading
        icon={submitted ? CheckCheck : Mail}
        title={submitted ? "Request received" : "Forgot your password?"}
        description={
          submitted
            ? `Your request for ${email} is ready. You can also use an email code to sign in.`
            : "Enter your workspace email to start a password reset."
        }
      />
      <View className="mt-8 gap-5">
        {!submitted && (
          <EmailField
            value={email}
            onChangeText={setValue}
            error={error}
            onSubmit={submit}
          />
        )}
        <Button
          className="h-12 rounded-xl sm:h-12"
          onPress={submitted ? () => router.replace("/sign-in") : submit}
        >
          <Text className="font-semibold">
            {submitted ? "Back to sign in" : "Request password reset"}
          </Text>
        </Button>
      </View>
    </AuthScreen>
  );
}
