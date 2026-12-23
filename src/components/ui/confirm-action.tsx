import { useState, type PropsWithChildren, type ReactNode } from "react";
import { View } from "react-native";
import {
  AlertTriangle,
  ArrowRightLeft,
  ShieldAlert,
  Trash2,
} from "lucide-react-native";
import { cn } from "@/lib/utils";
import { ApiFeedback } from "./api-feedback";
import { Button } from "./button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";
import { Icon } from "./icon";
import { Text } from "./text";

export type ConfirmAlertTone = "destructive" | "warning" | "info";

function inferConfirmTone(title: string): ConfirmAlertTone {
  const lower = title.toLowerCase();
  if (
    lower.includes("delete") ||
    lower.includes("remove") ||
    lower.includes("disconnect") ||
    lower.includes("destroy")
  ) {
    return "destructive";
  }
  if (
    lower.includes("transfer") ||
    lower.includes("leave") ||
    lower.includes("archive") ||
    lower.includes("reset") ||
    lower.includes("revoke")
  ) {
    return "warning";
  }
  return "info";
}

function toneMeta(tone: ConfirmAlertTone, title: string) {
  const lower = title.toLowerCase();
  switch (tone) {
    case "destructive":
      return {
        icon: lower.includes("delete") || lower.includes("remove")
          ? Trash2
          : AlertTriangle,
        outerRing: "bg-destructive/10",
        innerRing: "bg-destructive/15 border-destructive/20",
        iconColor: "text-destructive",
        confirmVariant: "destructive" as const,
        confirmText: "text-destructive-foreground",
      };
    case "warning":
      return {
        icon: lower.includes("transfer") ? ArrowRightLeft : AlertTriangle,
        outerRing: "bg-pastel-warning/55",
        innerRing: "bg-pastel-warning border-warning/25",
        iconColor: "text-warning",
        confirmVariant: "navy" as const,
        confirmText: "text-white",
      };
    default:
      return {
        icon: ShieldAlert,
        outerRing: "bg-pastel-info/60",
        innerRing: "bg-pastel-info border-pastel-info-border",
        iconColor: "text-primary",
        confirmVariant: "navy" as const,
        confirmText: "text-white",
      };
  }
}

export function ConfirmAlertDialog({
  open,
  onOpenChange,
  title,
  description,
  tone,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  pending = false,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  tone?: ConfirmAlertTone;
  confirmLabel?: string;
  cancelLabel?: string;
  pending?: boolean;
  error?: unknown;
  onConfirm: () => void;
}) {
  const resolvedTone = tone ?? inferConfirmTone(title);
  const meta = toneMeta(resolvedTone, title);

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!pending) onOpenChange(value);
      }}
    >
      <DialogContent className="max-w-sm gap-5 rounded-3xl border border-border/80 bg-background p-6">
        <View className="items-center gap-3.5 pt-1">
          <View
            className={cn(
              "size-16 items-center justify-center rounded-full",
              meta.outerRing,
            )}
          >
            <View
              className={cn(
                "size-12 items-center justify-center rounded-full border",
                meta.innerRing,
              )}
            >
              <Icon as={meta.icon} size={22} className={meta.iconColor} />
            </View>
          </View>

          <DialogHeader className="items-center gap-1.5">
            <DialogTitle className="text-center text-lg font-bold tracking-tight text-foreground">
              {title}
            </DialogTitle>
            {description ? (
              <Text className="text-center text-sm leading-5 text-muted-foreground">
                {description}
              </Text>
            ) : null}
          </DialogHeader>
        </View>

        <ApiFeedback error={error} />

        <View className="flex-row gap-2.5">
          <Button
            variant="outline"
            disabled={pending}
            className="h-11 flex-1 rounded-xl border-border/80 bg-background"
            onPress={() => onOpenChange(false)}
          >
            <Text className="text-sm font-semibold text-foreground">
              {cancelLabel}
            </Text>
          </Button>
          <Button
            variant={meta.confirmVariant}
            disabled={pending}
            className="h-11 flex-1 rounded-xl"
            onPress={onConfirm}
          >
            <Text className={cn("text-sm font-semibold", meta.confirmText)}>
              {pending ? "Please wait..." : confirmLabel}
            </Text>
          </Button>
        </View>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmAction({
  title,
  description,
  tone,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  onConfirm,
  triggerVariant = "outline",
  triggerSize = "sm",
  triggerClassName,
  triggerTextClassName,
  triggerIcon,
  children,
}: PropsWithChildren<{
  title: string;
  description?: string;
  tone?: ConfirmAlertTone;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => Promise<unknown>;
  triggerVariant?: "outline" | "ghost" | "destructive" | "secondary";
  triggerSize?: "sm" | "default" | "icon";
  triggerClassName?: string;
  triggerTextClassName?: string;
  triggerIcon?: ReactNode;
}>) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();

  async function confirm() {
    setPending(true);
    setError(undefined);
    try {
      await onConfirm();
      setOpen(false);
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  const content = children ?? title;
  const isPrimitiveChild =
    typeof content === "string" || typeof content === "number";

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!pending) {
          setOpen(value);
          setError(undefined);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant={triggerVariant}
          size={triggerSize}
          accessibilityLabel={isPrimitiveChild ? String(content) : title}
          className={triggerClassName}
        >
          {triggerIcon || !isPrimitiveChild ? (
            <View className="flex-row items-center justify-center gap-1.5">
              {triggerIcon}
              {isPrimitiveChild ? (
                <Text className={triggerTextClassName}>{content}</Text>
              ) : (
                content
              )}
            </View>
          ) : (
            <Text className={triggerTextClassName}>{content}</Text>
          )}
        </Button>
      </DialogTrigger>
      <ConfirmAlertContent
        title={title}
        description={description}
        tone={tone}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        pending={pending}
        error={error}
        onCancel={() => {
          if (!pending) {
            setOpen(false);
            setError(undefined);
          }
        }}
        onConfirm={() => void confirm()}
      />
    </Dialog>
  );
}

function ConfirmAlertContent({
  title,
  description,
  tone,
  confirmLabel,
  cancelLabel,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  title: string;
  description?: string;
  tone?: ConfirmAlertTone;
  confirmLabel: string;
  cancelLabel: string;
  pending: boolean;
  error?: unknown;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const resolvedTone = tone ?? inferConfirmTone(title);
  const meta = toneMeta(resolvedTone, title);

  return (
    <DialogContent className="max-w-sm gap-5 rounded-3xl border border-border/80 bg-background p-6">
      <View className="items-center gap-3.5 pt-1">
        <View
          className={cn(
            "size-16 items-center justify-center rounded-full",
            meta.outerRing,
          )}
        >
          <View
            className={cn(
              "size-12 items-center justify-center rounded-full border",
              meta.innerRing,
            )}
          >
            <Icon as={meta.icon} size={22} className={meta.iconColor} />
          </View>
        </View>

        <DialogHeader className="items-center gap-1.5">
          <DialogTitle className="text-center text-lg font-bold tracking-tight text-foreground">
            {title}
          </DialogTitle>
          {description ? (
            <Text className="text-center text-sm leading-5 text-muted-foreground">
              {description}
            </Text>
          ) : null}
        </DialogHeader>
      </View>

      <ApiFeedback error={error} />

      <View className="flex-row gap-2.5">
        <Button
          variant="outline"
          disabled={pending}
          className="h-11 flex-1 rounded-xl border-border/80 bg-background"
          onPress={onCancel}
        >
          <Text className="text-sm font-semibold text-foreground">
            {cancelLabel}
          </Text>
        </Button>
        <Button
          variant={meta.confirmVariant}
          disabled={pending}
          className="h-11 flex-1 rounded-xl"
          onPress={onConfirm}
        >
          <Text className={cn("text-sm font-semibold", meta.confirmText)}>
            {pending ? "Please wait..." : confirmLabel}
          </Text>
        </Button>
      </View>
    </DialogContent>
  );
}
