import type { PropsWithChildren } from "react";

import type { Workspace } from "./data";
import { useAuthStore, type AuthAccess } from "@/store/use-auth-store";
import { useWorkStore } from "@/store/use-work-store";

type Session = {
  email: string;
  access: AuthAccess;
  signedIn: boolean;
  workspace: Workspace;
};

export function WorkspaceProvider({ children }: PropsWithChildren) {
  return <>{children}</>;
}

export function useSession() {
  const email = useAuthStore((s) => s.email);
  const access = useAuthStore((s) => s.access);
  const signedIn = useAuthStore((s) => s.signedIn);
  const workspace = useAuthStore((s) => s.selectedWorkspace);
  const setEmail = useAuthStore((s) => s.setEmail);
  const signIn = useAuthStore((s) => s.signIn);
  const selectWorkspace = useAuthStore((s) => s.selectWorkspace);
  const signOut = useAuthStore((s) => s.signOut);

  const session: Session = {
    email,
    access,
    signedIn,
    workspace,
  };

  return {
    session,
    setEmail,
    signIn,
    selectWorkspace,
    signOut,
  };
}

export function useWork() {
  const tasks = useWorkStore((s) => s.tasks);
  const toggleTask = useWorkStore((s) => s.toggleTask);
  const addTask = useWorkStore((s) => s.addTask);

  return { tasks, toggleTask, addTask };
}
