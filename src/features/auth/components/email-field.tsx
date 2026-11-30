import { Mail } from "lucide-react-native";
import { View } from "react-native";

import { FieldError } from "@/components/layout/auth-screen";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function EmailField({
  value,
  onChangeText,
  error,
  onSubmit,
}: {
  value: string;
  onChangeText: (value: string) => void;
  error: string | null;
  onSubmit?: () => void;
}) {
  return (
    <View>
      <Label
        nativeID="email-label"
        htmlFor="email"
        className="text-[13px] font-semibold"
      >
        Email address
      </Label>
      <View className="relative mt-2 justify-center">
        <Input
          nativeID="email"
          testID="auth-email"
          aria-labelledby="email-label"
          accessibilityLabel="Email address"
          value={value}
          onChangeText={onChangeText}
          placeholder="Enter your email"
          inputMode="email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="go"
          onSubmitEditing={onSubmit}
          aria-invalid={!!error}
          className={cn(
            "h-12 rounded-xl pl-11 text-sm shadow-none sm:h-12",
            error && "border-destructive",
          )}
        />
        <View pointerEvents="none" className="absolute left-4">
          <Icon as={Mail} size={18} className="text-muted-foreground" />
        </View>
      </View>
      <FieldError message={error} />
    </View>
  );
}
