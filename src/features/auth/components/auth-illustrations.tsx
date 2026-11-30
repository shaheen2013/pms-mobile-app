import { Info } from "lucide-react-native";
import { View } from "react-native";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";

import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

export type AuthHeroVariant =
  | "shield-key"
  | "mail-check"
  | "lock-question"
  | "success-check";

export function AuthHeroIcon({ variant }: { variant: AuthHeroVariant }) {
  const isSuccess = variant === "success-check";

  return (
    <View
      className={cn(
        "size-24 items-center justify-center rounded-full",
        isSuccess ? "bg-pastel-success" : "bg-pastel-info",
      )}
    >
      {variant === "shield-key" && (
        <Svg width={56} height={56} viewBox="0 0 56 56" aria-hidden>
          <Defs>
            <LinearGradient id="shield-grad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#60A5FA" />
              <Stop offset="1" stopColor="#1976F3" />
            </LinearGradient>
          </Defs>
          <Path
            d="M28 5L9 13V26.5C9 38.2 17.1 48.6 28 51.5C38.9 48.6 47 38.2 47 26.5V13L28 5Z"
            fill="url(#shield-grad)"
          />
          <Circle
            cx="23.5"
            cy="24.5"
            r="4.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.8"
          />
          <Path
            d="M26.8 27.8L34.5 35.5M31.5 32.5L34.5 29.5"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      )}

      {variant === "mail-check" && (
        <Svg width={60} height={60} viewBox="0 0 60 60" aria-hidden>
          <Defs>
            <LinearGradient id="mail-grad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#BFDBFE" />
              <Stop offset="1" stopColor="#3B82F6" />
            </LinearGradient>
          </Defs>
          <Rect
            x="6"
            y="14"
            width="40"
            height="27"
            rx="5"
            fill="url(#mail-grad)"
            transform="rotate(-8 26 27)"
          />
          <Path
            d="M9 17L26 29L43 15"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            transform="rotate(-8 26 27)"
          />
          <Circle
            cx="44"
            cy="39"
            r="10"
            fill="#1976F3"
            stroke="#FFFFFF"
            strokeWidth="2.4"
          />
          <Path
            d="M39.5 39L42.8 42.3L48.5 36.2"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      )}

      {variant === "lock-question" && (
        <Svg width={56} height={56} viewBox="0 0 56 56" aria-hidden>
          <Defs>
            <LinearGradient id="lock-grad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#60A5FA" />
              <Stop offset="1" stopColor="#1976F3" />
            </LinearGradient>
          </Defs>
          <Path
            d="M19 23V17C19 12 23 8 28 8C33 8 37 12 37 17V23"
            fill="none"
            stroke="#93C5FD"
            strokeWidth="4.6"
            strokeLinecap="round"
          />
          <Rect x="13" y="23" width="30" height="24" rx="6" fill="url(#lock-grad)" />
          <Path
            d="M24.8 31.8C24.8 30 26.2 28.6 28 28.6C29.8 28.6 31.2 30 31.2 31.8C31.2 33.1 30.4 33.9 29.1 34.5C28.3 34.9 28 35.4 28 36.4V37.2"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <Circle cx="28" cy="41.2" r="1.7" fill="#FFFFFF" />
        </Svg>
      )}

      {variant === "success-check" && (
        <Svg width={56} height={56} viewBox="0 0 56 56" aria-hidden>
          <Circle cx="28" cy="28" r="22" fill="#86EFAC" fillOpacity="0.55" />
          <Path
            d="M19 28.5L25.2 34.7L37.5 22.3"
            fill="none"
            stroke="#16A34A"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      )}
    </View>
  );
}

export function OnboardingClipboardIllustration() {
  return (
    <View className="items-center justify-center py-2">
      <View className="bg-pastel-info/85 size-48 items-center justify-center rounded-full">
        <Svg width={154} height={154} viewBox="0 0 156 156" aria-hidden>
          <Defs>
            <LinearGradient id="board-bg" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#60A5FA" />
              <Stop offset="1" stopColor="#1976F3" />
            </LinearGradient>
          </Defs>
          <Rect
            x="22"
            y="36"
            width="84"
            height="94"
            rx="14"
            fill="#BFDBFE"
            fillOpacity="0.55"
            transform="rotate(-12 64 83)"
          />
          <Rect
            x="48"
            y="34"
            width="84"
            height="94"
            rx="14"
            fill="#93C5FD"
            fillOpacity="0.45"
            transform="rotate(8 90 81)"
          />
          <Rect
            x="33"
            y="24"
            width="90"
            height="106"
            rx="15"
            fill="url(#board-bg)"
            transform="rotate(-5 78 77)"
          />
          <Rect
            x="59"
            y="16"
            width="38"
            height="15"
            rx="7.5"
            fill="#0B2E5B"
            transform="rotate(-5 78 77)"
          />
          <Rect
            x="43"
            y="37"
            width="70"
            height="82"
            rx="10"
            fill="#FFFFFF"
            transform="rotate(-5 78 77)"
          />
          <Rect x="51" y="51" width="12" height="12" rx="3.5" fill="#1976F3" />
          <Path
            d="M54 57L56.2 59.2L60.2 54.8"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Rect x="69" y="54" width="35" height="6" rx="3" fill="#CBD5E1" />

          <Rect x="52" y="70" width="12" height="12" rx="3.5" fill="#1976F3" />
          <Path
            d="M55 76L57.2 78.2L61.2 73.8"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Rect x="70" y="73" width="33" height="6" rx="3" fill="#CBD5E1" />

          <Rect x="53" y="89" width="12" height="12" rx="3.5" fill="#1976F3" />
          <Path
            d="M56 95L58.2 97.2L62.2 92.8"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Rect x="71" y="92" width="27" height="6" rx="3" fill="#CBD5E1" />
        </Svg>
      </View>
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
          <Text className="text-foreground text-[14px] font-semibold">
            {title}
          </Text>
          <Text className="text-muted-foreground text-[13px] leading-[19px]">
            {description}
          </Text>
        </View>
      </CardContent>
    </Card>
  );
}
