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
        "size-20 items-center justify-center rounded-full",
        isSuccess ? "bg-[#E6F9ED]" : "bg-[#E8F3FF]",
      )}
    >
      {variant === "shield-key" && (
        <Svg width={44} height={44} viewBox="0 0 48 48" aria-hidden>
          <Defs>
            <LinearGradient id="shield-grad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#3B82F6" />
              <Stop offset="1" stopColor="#1976F3" />
            </LinearGradient>
          </Defs>
          <Path
            d="M24 5L9 11.5V22.5C9 32.1 15.4 40.9 24 43.5C32.6 40.9 39 32.1 39 22.5V11.5L24 5Z"
            fill="url(#shield-grad)"
          />
          <Circle cx="21" cy="22" r="4" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
          <Path
            d="M24.5 22H31M29 22V25.5"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </Svg>
      )}

      {variant === "mail-check" && (
        <Svg width={46} height={46} viewBox="0 0 48 48" aria-hidden>
          <Defs>
            <LinearGradient id="mail-grad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#93C5FD" />
              <Stop offset="1" stopColor="#3B82F6" />
            </LinearGradient>
          </Defs>
          <Rect x="6" y="12" width="32" height="22" rx="4" fill="url(#mail-grad)" />
          <Path
            d="M8 14L22 24.5L36 14"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx="36" cy="31" r="8" fill="#1976F3" stroke="#FFFFFF" strokeWidth="2" />
          <Path
            d="M32.5 31L35 33.5L39.5 28.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      )}

      {variant === "lock-question" && (
        <Svg width={44} height={44} viewBox="0 0 48 48" aria-hidden>
          <Defs>
            <LinearGradient id="lock-grad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#60A5FA" />
              <Stop offset="1" stopColor="#1976F3" />
            </LinearGradient>
          </Defs>
          <Path
            d="M16 20V15C16 10.6 19.6 7 24 7C28.4 7 32 10.6 32 15V20"
            fill="none"
            stroke="#93C5FD"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <Rect x="11" y="20" width="26" height="21" rx="5" fill="url(#lock-grad)" />
          <Path
            d="M21.5 27.5C21.5 26.1 22.6 25 24 25C25.4 25 26.5 26.1 26.5 27.5C26.5 28.6 25.8 29.3 24.8 29.8C24.2 30.1 24 30.5 24 31.3V32"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <Circle cx="24" cy="35.3" r="1.4" fill="#FFFFFF" />
        </Svg>
      )}

      {variant === "success-check" && (
        <Svg width={44} height={44} viewBox="0 0 48 48" aria-hidden>
          <Circle cx="24" cy="24" r="18" fill="#86EFAC" fillOpacity="0.45" />
          <Path
            d="M16.5 24.5L21.5 29.5L31.5 19.5"
            fill="none"
            stroke="#16A34A"
            strokeWidth="3.2"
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
      <View className="size-44 items-center justify-center rounded-full bg-[#E8F3FF]/80">
        <Svg width={132} height={132} viewBox="0 0 140 140" aria-hidden>
          <Defs>
            <LinearGradient id="board-bg" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#60A5FA" />
              <Stop offset="1" stopColor="#1976F3" />
            </LinearGradient>
          </Defs>
          <Rect
            x="28"
            y="22"
            width="84"
            height="98"
            rx="14"
            fill="url(#board-bg)"
            transform="rotate(-5 70 70)"
          />
          <Rect
            x="52"
            y="14"
            width="36"
            height="14"
            rx="7"
            fill="#0B2E5B"
            transform="rotate(-5 70 70)"
          />
          <Rect
            x="38"
            y="34"
            width="64"
            height="74"
            rx="9"
            fill="#FFFFFF"
            transform="rotate(-5 70 70)"
          />
          <Circle cx="51" cy="53" r="5" fill="#1976F3" />
          <Path d="M49 53L50.5 54.5L53.5 51.5" stroke="#FFFFFF" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <Rect x="61" y="50" width="32" height="5" rx="2.5" fill="#CBD5E1" />

          <Circle cx="52" cy="70" r="5" fill="#1976F3" />
          <Path d="M50 70L51.5 71.5L54.5 68.5" stroke="#FFFFFF" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <Rect x="62" y="67" width="30" height="5" rx="2.5" fill="#CBD5E1" />

          <Circle cx="53" cy="87" r="5" fill="#1976F3" />
          <Path d="M51 87L52.5 88.5L55.5 85.5" stroke="#FFFFFF" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <Rect x="63" y="84" width="24" height="5" rx="2.5" fill="#CBD5E1" />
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
    <View className="flex-row items-start gap-3 rounded-xl border border-[#DCEAFE] bg-[#F2F7FF] p-4">
      <View className="mt-0.5">
        <Icon as={Info} size={18} className="text-[#1976F3]" />
      </View>
      <View className="flex-1 gap-1">
        <Text className="text-[13px] font-semibold text-[#0F172A]">{title}</Text>
        <Text className="text-xs leading-[18px] text-[#64748B]">
          {description}
        </Text>
      </View>
    </View>
  );
}
