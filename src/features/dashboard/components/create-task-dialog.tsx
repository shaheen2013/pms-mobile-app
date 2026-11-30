import { Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { FieldError } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Text } from "@/components/ui/text";
import { useWork } from "@/features/workspace/provider";

export function CreateTaskDialog({
  floating = false,
  onCreated,
}: {
  floating?: boolean;
  onCreated?: () => void;
}) {
  const { addTask } = useWork();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  function create() {
    if (!title.trim()) {
      setError("Give your task a name.");
      return;
    }
    addTask(title);
    setTitle("");
    setError(null);
    setOpen(false);
    onCreated?.();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size={floating ? "icon" : "default"}
          accessibilityLabel="Create a task"
          className={
            floating
              ? "absolute bottom-5 right-5 size-14 rounded-full border border-white/30 shadow-lg shadow-primary/25 sm:size-14"
              : "h-11 gap-2 rounded-xl"
          }
        >
          <Icon
            as={Plus}
            size={floating ? 27 : 18}
            className="text-primary-foreground"
          />
          {!floating && <Text>New task</Text>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create a task</DialogTitle>
          <DialogDescription>
            A small step toward your next milestone.
          </DialogDescription>
        </DialogHeader>
        <View>
          <Label htmlFor="task-title" className="mb-2 text-sm">
            Task name
          </Label>
          <Input
            nativeID="task-title"
            accessibilityLabel="Task name"
            value={title}
            onChangeText={(value) => {
              setTitle(value);
              setError(null);
            }}
            placeholder="What needs to get done?"
            maxLength={120}
            autoFocus
            className="h-12 rounded-xl sm:h-12"
            onSubmitEditing={create}
            returnKeyType="done"
          />
          <FieldError message={error} />
        </View>
        <Button className="h-11 rounded-xl" onPress={create}>
          <Text>Create task</Text>
        </Button>
      </DialogContent>
    </Dialog>
  );
}
