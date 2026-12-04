import { create } from "zustand";
import type { UploadFile } from "@/lib/api/uploads";

let sequence = 0;
export function newDraftId() {
  return `mobile-${Date.now().toString(36)}-${++sequence}-${Math.random().toString(36).slice(2)}`;
}
export type ChatDraft = {
  body: string;
  files: UploadFile[];
  fileIds: number[];
  clientId: string;
  attempted: boolean;
};
export const emptyDraft = (): ChatDraft => ({
  body: "",
  files: [],
  fileIds: [],
  clientId: newDraftId(),
  attempted: false,
});

export const useChatStore = create<{
  connected: boolean;
  drafts: Record<string, ChatDraft>;
  patchDraft: (key: string, patch: Partial<ChatDraft>) => void;
  clearDraft: (key: string) => void;
  reset: () => void;
}>((set) => ({
  connected: false,
  drafts: {},
  patchDraft: (key, patch) =>
    set((state) => ({
      drafts: {
        ...state.drafts,
        [key]: { ...(state.drafts[key] ?? emptyDraft()), ...patch },
      },
    })),
  clearDraft: (key) =>
    set((state) => {
      const drafts = { ...state.drafts };
      delete drafts[key];
      return { drafts };
    }),
  reset: () => set({ connected: false, drafts: {} }),
}));
