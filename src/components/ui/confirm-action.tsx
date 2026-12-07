import { useState, type PropsWithChildren } from "react";
import { Button } from "./button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";
import { Text } from "./text";
import { ApiFeedback } from "./api-feedback";

export function ConfirmAction({
  title,
  description,
  onConfirm,
  triggerVariant = "outline",
  triggerSize = "sm",
  triggerClassName,
  triggerTextClassName,
  children,
}: PropsWithChildren<{
  title: string;
  description?: string;
  onConfirm: () => Promise<unknown>;
  triggerVariant?: "outline" | "ghost" | "destructive" | "secondary";
  triggerSize?: "sm" | "default" | "icon";
  triggerClassName?: string;
  triggerTextClassName?: string;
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
          className={triggerClassName}
        >
          <Text className={triggerTextClassName}>{children ?? title}</Text>
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {description ? (
          <Text className="text-sm text-muted-foreground">{description}</Text>
        ) : null}
        <ApiFeedback error={error} />
        <Button
          variant="destructive"
          disabled={pending}
          onPress={() => void confirm()}
        >
          <Text>{pending ? "Please wait..." : "Confirm"}</Text>
        </Button>
      </DialogContent>
    </Dialog>
  );
}
