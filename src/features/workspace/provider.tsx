import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

import { INITIAL_TASKS, WORKSPACES, type Task, type Workspace } from "./data";

type Session = {
  email: string;
  access: "staff" | "client";
  signedIn: boolean;
  workspace: Workspace;
};

const INITIAL_SESSION: Session = {
  email: "",
  access: "staff",
  signedIn: false,
  workspace: WORKSPACES[0],
};

type SessionContextValue = {
  session: Session;
  setEmail: (email: string) => void;
  signIn: (access?: Session["access"]) => void;
  selectWorkspace: (id: string) => void;
  signOut: () => void;
};

type WorkContextValue = {
  tasks: Task[];
  toggleTask: (id: string) => void;
  addTask: (title: string) => void;
};

const SessionContext = createContext<SessionContextValue | null>(null);
const WorkContext = createContext<WorkContextValue | null>(null);

export function WorkspaceProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState(INITIAL_SESSION);
  const [tasks, setTasks] = useState(INITIAL_TASKS);

  const setEmail = useCallback((email: string) => {
    setSession((current) => ({
      ...current,
      email: email.trim().toLowerCase(),
    }));
  }, []);
  const signIn = useCallback((access: Session["access"] = "staff") => {
    setSession((current) => ({ ...current, access, signedIn: true }));
  }, []);
  const selectWorkspace = useCallback((id: string) => {
    const workspace = WORKSPACES.find((item) => item.id === id);
    if (workspace) setSession((current) => ({ ...current, workspace }));
  }, []);
  const signOut = useCallback(() => {
    setSession(INITIAL_SESSION);
    setTasks(INITIAL_TASKS);
  }, []);
  const toggleTask = useCallback((id: string) => {
    setTasks((current) =>
      current.map((task) =>
        task.id === id ? { ...task, completed: !task.completed } : task,
      ),
    );
  }, []);
  const addTask = useCallback((title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    setTasks((current) => [
      {
        id: `task-${current.length + 1}`,
        title: trimmed,
        project: "PMS launch",
        due: "Today",
        completed: false,
      },
      ...current,
    ]);
  }, []);

  const sessionValue = useMemo(
    () => ({ session, setEmail, signIn, selectWorkspace, signOut }),
    [session, setEmail, signIn, selectWorkspace, signOut],
  );
  const workValue = useMemo(
    () => ({ tasks, toggleTask, addTask }),
    [tasks, toggleTask, addTask],
  );

  return (
    <SessionContext.Provider value={sessionValue}>
      <WorkContext.Provider value={workValue}>{children}</WorkContext.Provider>
    </SessionContext.Provider>
  );
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context)
    throw new Error("useSession must be used within WorkspaceProvider");
  return context;
}

export function useWork() {
  const context = useContext(WorkContext);
  if (!context)
    throw new Error("useWork must be used within WorkspaceProvider");
  return context;
}
