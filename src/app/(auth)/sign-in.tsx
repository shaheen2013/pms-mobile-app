import { router } from "expo-router";
import {
  ChevronRight,
  Info,
  KeyRound,
  LockKeyhole,
  Mail,
} from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { BrandMark } from "@/components/brand/brand-mark";
import { AuthHeading, AuthScreen } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { EmailField } from "@/features/auth/components/email-field";
import { validateEmail } from "@/features/auth/validation";
import { useSession } from "@/features/workspace/provider";

export default function SignInScreen() {
  const { session, setEmail } = useSession();
  const [email, setValue] = useState(session.email);
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const message = validateEmail(email);
    setError(message);
    if (message) return;
    setEmail(email);
    router.push("/verify-email");
  }

  return (
    <AuthScreen className="pt-12">
      <BrandMark />
      <View className="mb-6 mt-5">
        <AuthHeading
          title={"Welcome to\nMediusware PMS"}
          description="Sign in to continue to your workspace."
        />
      </View>
      <Tabs
        value="email"
        onValueChange={(value) => {
          if (value === "client") router.push("/client-access");
        }}
      >
        <TabsList className="h-11 w-full rounded-xl border border-border/70 bg-muted/60 p-1">
          <TabsTrigger
            value="email"
            className="h-9 flex-1 gap-2 border-primary/40 bg-primary/5 shadow-none"
          >
            <Icon as={Mail} size={15} className="text-primary" />
            <Text className="text-xs font-semibold text-primary">
              Email sign in
            </Text>
          </TabsTrigger>
          <TabsTrigger value="client" className="h-9 flex-1 gap-2">
            <Icon as={KeyRound} size={15} className="text-muted-foreground" />
            <Text className="text-xs font-medium">Client access</Text>
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <View className="mt-5 gap-4">
        <EmailField
          value={email}
          onChangeText={(value) => {
            setValue(value);
            if (error) setError(null);
          }}
          error={error}
          onSubmit={submit}
        />
        <Button className="h-12 rounded-xl sm:h-12" onPress={submit}>
          <Text className="font-semibold">Continue</Text>
        </Button>
      </View>
      <View className="my-5 flex-row items-center gap-3">
        <Separator className="flex-1" />
        <Text className="text-xs text-muted-foreground">or</Text>
        <Separator className="flex-1" />
      </View>
      <Button
        variant="outline"
        className="h-12 gap-2 rounded-xl bg-card shadow-none sm:h-12"
        onPress={() => router.push("/password-sign-in")}
      >
        <Icon as={LockKeyhole} size={17} />
        <Text className="text-sm font-semibold">Sign in with password</Text>
      </Button>
      <Button
        variant="link"
        className="mt-1 h-11"
        onPress={() => router.push("/reset-password")}
      >
        <Text className="text-xs font-semibold">Forgot password?</Text>
      </Button>
      <Button
        variant="ghost"
        className="mt-3 h-auto min-h-16 justify-start gap-3 rounded-xl bg-primary/6 px-4 py-3"
        onPress={() => router.push("/client-access")}
      >
        <Icon as={Info} size={19} className="text-primary" />
        <View className="flex-1 gap-0.5">
          <Text className="text-xs font-semibold">New client?</Text>
          <Text className="text-[11px] text-muted-foreground">
            Use a client access code to continue.
          </Text>
        </View>
        <Icon as={ChevronRight} size={16} className="text-muted-foreground" />
      </Button>
    </AuthScreen>
  );
}
