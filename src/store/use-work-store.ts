import { create } from "zustand";

import { INITIAL_TASKS, type Task } from "@/features/workspace/data";

type WorkState = {
  tasks: Task[];
  toggleTask: (id: string) => void;
  addTask: (title: string) => void;
  resetTasks: () => void;
};

export const useWorkStore = create<WorkState>((set) => ({
  tasks: INITIAL_TASKS,
  toggleTask: (id) =>
    set((state) => ({
      tasks: state.tasks.map((task) =>
        task.id === id ? { ...task, completed: !task.completed } : task,
      ),
    })),
  addTask: (title) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    set((state) => ({
      tasks: [
        {
          id: `task-${state.tasks.length + 1}`,
          title: trimmed,
          project: "PMS launch",
          due: "Today",
          completed: false,
        },
        ...state.tasks,
      ],
    }));
  },
  resetTasks: () => set({ tasks: INITIAL_TASKS }),
}));
