import { useQueries } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import {
  resolveTaskStatus,
  shownMilestoneStatuses,
  toSprintStatus,
  type ResolvedTaskStatus,
} from "@/lib/milestone-status";
import { ApiError } from "../client";
import { fetchMilestoneTaskStatuses } from "../milestones";
import { qk } from "../query-keys";
import type { MilestoneTaskStatus, MyTask, SprintStatus } from "../types";

function isPositiveId(val: number | undefined): val is number {
  return val !== undefined && Number.isFinite(val) && val > 0;
}

/**
 * Fetches and caches milestone statuses for any milestones referenced by
 * `MyTask.milestone_status`, so My Work and Home show the same task statuses
 * as PMS Web without extra calls when tasks don't carry `milestone_status`.
 */
export function useMyTasksMilestoneStatusMap(tasks: MyTask[]) {
  const milestoneScopes = useMemo(() => {
    const map = new Map<
      string,
      { unitId: number; projectId: number; milestoneId: number }
    >();
    for (const task of tasks) {
      if (
        typeof task.milestone_status === "number" &&
        task.milestone_status > 0 &&
        isPositiveId(task.unit_id) &&
        isPositiveId(task.project_id) &&
        isPositiveId(task.milestone_id)
      ) {
        const key = `${task.unit_id}:${task.project_id}:${task.milestone_id}`;
        if (!map.has(key)) {
          map.set(key, {
            unitId: task.unit_id,
            projectId: task.project_id,
            milestoneId: task.milestone_id,
          });
        }
      }
    }
    return [...map.entries()];
  }, [tasks]);

  const statusQueries = useQueries({
    queries: milestoneScopes.map(([, scope]) => ({
      queryKey: qk.milestones.statuses(
        scope.unitId,
        scope.projectId,
        scope.milestoneId,
      ),
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        try {
          return await fetchMilestoneTaskStatuses(
            scope.unitId,
            scope.projectId,
            scope.milestoneId,
            undefined,
            signal,
          );
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) {
            return [] as MilestoneTaskStatus[];
          }
          throw err;
        }
      },
      refetchOnMount: "always" as const,
      refetchOnWindowFocus: "always" as const,
    })),
  });

  const version = statusQueries.map((q) => q.dataUpdatedAt).join(",");

  const statusesByMilestone = useMemo(() => {
    const map = new Map<
      string,
      { shown: SprintStatus[]; all: SprintStatus[] }
    >();
    milestoneScopes.forEach(([key], index) => {
      const raw = statusQueries[index]?.data;
      if (!raw || raw.length === 0) return;
      map.set(key, {
        shown: shownMilestoneStatuses(raw).map((st) => toSprintStatus(st)),
        all: raw.map((st) => toSprintStatus(st)),
      });
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [milestoneScopes, version]);

  const resolve = useCallback(
    (task: MyTask): ResolvedTaskStatus => {
      const key = `${task.unit_id}:${task.project_id}:${task.milestone_id}`;
      const entry = statusesByMilestone.get(key);
      if (entry && entry.all.length > 0) {
        return resolveTaskStatus(task, entry.shown, {
          usesMilestoneStatuses: true,
          allMilestoneStatuses: entry.all,
        });
      }
      if (
        task.milestone_status_detail?.name?.trim() ||
        task.milestone_status_name?.trim()
      ) {
        return resolveTaskStatus(task, [], { usesMilestoneStatuses: true });
      }
      return resolveTaskStatus(task, [], { usesMilestoneStatuses: false });
    },
    [statusesByMilestone],
  );

  return { resolve };
}
