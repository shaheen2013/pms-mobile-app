import { useState } from "react";
import { Settings2 } from "lucide-react-native";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { Board } from "@/lib/api/types";
import { BoardForm } from "./board-form";

export function BoardSettings({
  unitId,
  board,
}: {
  unitId: number;
  board: Board;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="size-10 rounded-full bg-white/10"
        accessibilityLabel="Board settings"
        onPress={() => setOpen(true)}
      >
        <Icon as={Settings2} size={19} className="text-white" />
      </Button>
      {open ? (
        <BoardForm
          unitId={unitId}
          board={board}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
