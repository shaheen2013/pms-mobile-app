import {
  Briefcase,
  Clock,
  Heart,
  PartyPopper,
  Smile,
  ThumbsUp,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

type EmojiCategoryKey = "quick" | "smileys" | "gestures" | "celebrate" | "work";

const DEFAULT_QUICK_EMOJIS = [
  "👍",
  "❤️",
  "😂",
  "🎉",
  "🔥",
  "🙌",
  "👏",
  "✅",
  "😊",
  "😍",
  "🙏",
  "🚀",
  "💯",
  "👀",
  "🤔",
  "👌",
];

const EMOJI_CATEGORIES: readonly {
  key: EmojiCategoryKey;
  label: string;
  icon: typeof Smile;
  emojis: readonly string[];
}[] = [
  {
    key: "quick",
    label: "Quick",
    icon: Clock,
    emojis: DEFAULT_QUICK_EMOJIS,
  },
  {
    key: "smileys",
    label: "Smileys",
    icon: Smile,
    emojis: [
      "😀",
      "😃",
      "😄",
      "😁",
      "😆",
      "😅",
      "😂",
      "🤣",
      "😊",
      "😇",
      "🙂",
      "😉",
      "😌",
      "😍",
      "🥰",
      "😘",
      "😋",
      "😜",
      "🤪",
      "😎",
      "🤩",
      "🥳",
      "🤔",
      "🤨",
      "😐",
      "🙄",
      "😬",
      "😔",
      "😢",
      "😭",
      "😤",
      "🤯",
    ],
  },
  {
    key: "gestures",
    label: "Hands",
    icon: ThumbsUp,
    emojis: [
      "👍",
      "👎",
      "👌",
      "✌️",
      "🤞",
      "🤟",
      "🤘",
      "🤙",
      "👋",
      "🤚",
      "🖐️",
      "✋",
      "👏",
      "🙌",
      "🫶",
      "🤝",
      "🙏",
      "💪",
      "☝️",
      "👇",
      "👈",
      "👉",
      "🫡",
      "✍️",
    ],
  },
  {
    key: "celebrate",
    label: "Vibe",
    icon: PartyPopper,
    emojis: [
      "❤️",
      "🧡",
      "💛",
      "💚",
      "💙",
      "💜",
      "🖤",
      "🤍",
      "💖",
      "✨",
      "🌟",
      "⭐",
      "🔥",
      "💥",
      "🎉",
      "🎊",
      "🥳",
      "🏆",
      "🥇",
      "🎯",
      "🚀",
      "🌈",
      "☕",
      "🍕",
    ],
  },
  {
    key: "work",
    label: "Work",
    icon: Briefcase,
    emojis: [
      "✅",
      "☑️",
      "❌",
      "⚠️",
      "🚨",
      "📌",
      "📍",
      "📝",
      "📋",
      "📎",
      "📁",
      "📊",
      "📈",
      "💡",
      "🔍",
      "🐛",
      "🛠️",
      "⚙️",
      "🔒",
      "🔑",
      "⏰",
      "📅",
      "💬",
      "📢",
    ],
  },
];

export function EmojiPickerTray({
  onSelect,
  onClose,
  className,
}: {
  onSelect: (emoji: string) => void;
  onClose: () => void;
  className?: string;
}) {
  const [category, setCategory] = useState<EmojiCategoryKey>("quick");
  const [recent, setRecent] = useState<string[]>(DEFAULT_QUICK_EMOJIS);

  const visibleEmojis = useMemo(() => {
    if (category === "quick") return recent;
    return (
      EMOJI_CATEGORIES.find((item) => item.key === category)?.emojis ??
      DEFAULT_QUICK_EMOJIS
    );
  }, [category, recent]);

  function handlePick(emoji: string) {
    setRecent((prev) => [emoji, ...prev.filter((e) => e !== emoji)].slice(0, 16));
    onSelect(emoji);
  }

  return (
    <View
      testID="emoji-picker-tray"
      className={cn(
        "mx-3 mb-2 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-lg shadow-black/10",
        className,
      )}
    >
      <View className="flex-row items-center justify-between gap-1 border-b border-border/60 bg-secondary/40 px-2.5 py-1.5">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          contentContainerClassName="flex-row items-center gap-1 pr-2"
          className="flex-1"
        >
          {EMOJI_CATEGORIES.map((tab) => {
            const active = category === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="button"
                accessibilityLabel={`Emoji category ${tab.label}`}
                accessibilityState={{ selected: active }}
                onPress={() => setCategory(tab.key)}
                className={cn(
                  "flex-row items-center gap-1 rounded-full px-2.5 py-1",
                  active ? "bg-brand-navy" : "bg-transparent active:bg-secondary",
                )}
              >
                <Icon
                  as={tab.icon}
                  size={12}
                  className={active ? "text-white" : "text-muted-foreground"}
                />
                <Text
                  className={cn(
                    "text-micro font-semibold",
                    active ? "text-white" : "text-muted-foreground",
                  )}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close emoji picker"
          onPress={onClose}
          className="size-6 items-center justify-center rounded-full bg-background"
        >
          <Icon as={X} size={12} className="text-muted-foreground" />
        </Pressable>
      </View>

      <ScrollView
        className="max-h-44"
        nestedScrollEnabled
        keyboardShouldPersistTaps="always"
        showsVerticalScrollIndicator={false}
        contentContainerClassName="flex-row flex-wrap justify-between gap-y-1 px-2.5 py-2"
      >
        {visibleEmojis.map((emoji) => (
          <Pressable
            key={`${category}-${emoji}`}
            accessibilityRole="button"
            accessibilityLabel={`Insert emoji ${emoji}`}
            onPress={() => handlePick(emoji)}
            className="size-10 items-center justify-center rounded-xl active:bg-pastel-info"
          >
            <Text className="text-2xl leading-none">{emoji}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export { Heart };
