import { router, useLocalSearchParams } from "expo-router";
import { LoaderCircle } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { BrandMark } from "@/components/brand/brand-mark";
import { AuthScreen } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useAuthStore } from "@/store/use-auth-store";

export default function TokenLoginScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const rawToken = typeof token === "string" ? token.trim() : "";
  const loginWithClientCode = useAuthStore((s) => s.loginWithClientCode);
  const apiError = useAuthStore((s) => s.error);
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (!rawToken || started.current) return;
    started.current = true;

    void loginWithClientCode(rawToken).then((ok) => {
      if (ok) {
        router.replace("/workspaces");
      } else {
        setFailed(true);
      }
    });
  }, [rawToken, loginWithClientCode]);

  if (!rawToken || failed) {
    return (
      <AuthScreen className="pt-16">
        <View className="items-center">
          <BrandMark size={64} />
          <Text variant="h3" className="text-foreground mt-6 text-center">
            Link not valid
          </Text>
          <Text variant="muted" className="mt-2.5 px-4 text-center text-base">
            {apiError ??
              "This sign-in link is invalid or has expired. Ask for a new link, or sign in with your email."}
          </Text>
        </View>
        <View className="mt-8">
          <Button
            variant="navy"
            size="lg"
            onPress={() => router.replace("/sign-in")}
          >
            <Text>Go to Sign In</Text>
          </Button>
        </View>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen className="pt-16">
      <View className="items-center">
        <BrandMark size={64} />
        <View className="mt-8 animate-spin motion-reduce:animate-none">
          <Icon as={LoaderCircle} size={36} className="text-primary" />
        </View>
        <Text variant="h3" className="text-foreground mt-6 text-center">
          Signing you in
        </Text>
        <Text variant="muted" className="mt-2.5 px-4 text-center text-base">
          Hold on while we verify your access link.
        </Text>
      </View>
    </AuthScreen>
  );
}
