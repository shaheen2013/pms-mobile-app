import { useRef, useState, type ComponentRef } from "react";
import { View } from "react-native";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const emptyCode = () => Array<string>(6).fill("");

export function CodeInput({
  value,
  onChange,
  mode = "numeric",
  error = false,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  mode?: "numeric" | "alphanumeric";
  error?: boolean;
}) {
  const refs = useRef<(ComponentRef<typeof Input> | null)[]>([]);
  const [focused, setFocused] = useState<number | null>(null);

  function update(index: number, text: string) {
    const clean =
      mode === "numeric"
        ? text.replace(/\D/g, "")
        : text.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const next = [...value];
    if (clean.length > 1) {
      const start = clean.length >= value.length ? 0 : index;
      clean
        .slice(0, value.length - start)
        .split("")
        .forEach((char, offset) => {
          next[start + offset] = char;
        });
      onChange(next);
      refs.current[Math.min(start + clean.length, value.length - 1)]?.focus();
      return;
    }
    next[index] = clean;
    onChange(next);
    if (clean && index < value.length - 1) refs.current[index + 1]?.focus();
  }

  return (
    <View
      className="w-full flex-row gap-2.5"
      accessibilityLabel={
        mode === "numeric"
          ? "Six-digit verification code"
          : "Six-character client access code"
      }
    >
      {value.map((digit, index) => (
        <Input
          key={index}
          testID={`auth-code-${index + 1}`}
          ref={(ref) => {
            refs.current[index] = ref;
          }}
          value={digit}
          accessibilityLabel={`${mode === "numeric" ? "Code digit" : "Access code character"} ${index + 1}`}
          inputMode={mode === "numeric" ? "numeric" : "text"}
          keyboardType={mode === "numeric" ? "number-pad" : "default"}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={6}
          autoComplete={
            mode === "numeric" && index === 0 ? "one-time-code" : "off"
          }
          textContentType={
            mode === "numeric" && index === 0 ? "oneTimeCode" : "none"
          }
          selectTextOnFocus
          onFocus={() => setFocused(index)}
          onBlur={() => setFocused(null)}
          onChangeText={(text) => update(index, text)}
          onKeyPress={({ nativeEvent }) => {
            if (nativeEvent.key === "Backspace" && !value[index] && index > 0)
              refs.current[index - 1]?.focus();
          }}
          aria-invalid={error}
          className={cn(
            "border-input bg-background text-foreground h-14 min-w-0 flex-1 rounded-xl px-0 text-center text-[22px] font-semibold shadow-sm shadow-black/5 sm:h-14",
            focused === index && "border-primary",
            error && "border-destructive",
          )}
        />
      ))}
    </View>
  );
}
