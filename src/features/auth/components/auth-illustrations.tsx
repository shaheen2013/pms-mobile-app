import { Image } from "expo-image";
import { Info } from "lucide-react-native";
import { View } from "react-native";

import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";

export type AuthHeroVariant =
  | "shield-key"
  | "mail-check"
  | "lock-question"
  | "success-check";

const HERO_ASSETS: Record<
  AuthHeroVariant,
  { source: number; width: number; height: number; label: string }
> = {
  "shield-key": {
    source: require("../../../../assets/auth/client-shield.png"),
    width: 116,
    height: 116,
    label: "Client access security shield",
  },
  "mail-check": {
    source: require("../../../../assets/auth/verify-email.png"),
    width: 128,
    height: 110,
    label: "Email verification envelope",
  },
  "lock-question": {
    source: require("../../../../assets/auth/forgot-lock.png"),
    width: 110,
    height: 116,
    label: "Password reset lock",
  },
  "success-check": {
    source: require("../../../../assets/auth/reset-success.png"),
    width: 100,
    height: 100,
    label: "Success checkmark",
  },
};

export function AuthHeroIcon({ variant }: { variant: AuthHeroVariant }) {
  const asset = HERO_ASSETS[variant];

  return (
    <View className="items-center justify-center">
      <Image
        source={asset.source}
        accessibilityLabel={asset.label}
        contentFit="contain"
        style={{ width: asset.width, height: asset.height }}
      />
    </View>
  );
}

const ONBOARDING_ASSETS = [
  {
    source: require("../../../../assets/auth/onboarding-clipboard.png"),
    width: 244,
    height: 168,
    label: "Manage projects and tasks checklist",
  },
  {
    source: require("../../../../assets/auth/onboarding-collab.png"),
    width: 244,
    height: 168,
    label: "Collaborate across business units and milestones",
  },
  {
    source: require("../../../../assets/auth/client-shield.png"),
    width: 168,
    height: 168,
    label: "Secure access for staff and clients",
  },
] as const;

export function OnboardingClipboardIllustration({
  slideIndex = 0,
}: {
  slideIndex?: number;
}) {
  const asset = ONBOARDING_ASSETS[slideIndex] ?? ONBOARDING_ASSETS[0];
  return (
    <View className="h-44 items-center justify-center py-1">
      <Image
        source={asset.source}
        accessibilityLabel={asset.label}
        contentFit="contain"
        style={{ width: asset.width, height: asset.height }}
      />
    </View>
  );
}

export function InfoCallout({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Card className="border-pastel-info-border bg-pastel-info/65 rounded-2xl py-0 shadow-none">
      <CardContent className="flex-row items-start gap-3.5 p-4">
        <View className="mt-0.5">
          <Icon as={Info} size={20} className="text-primary" />
        </View>
        <View className="flex-1 gap-1">
          <Text variant="small" className="text-foreground font-semibold">
            {title}
          </Text>
          <Text variant="caption">{description}</Text>
        </View>
      </CardContent>
    </Card>
  );
}
