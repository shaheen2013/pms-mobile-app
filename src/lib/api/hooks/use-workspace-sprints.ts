import { useQuery } from "@tanstack/react-query";

import {
  getSprintCategory,
  type SprintCategory,
} from "@/features/milestones/project-ui-helpers";
import {
  fetchProjectMilestones,
  fetchProjectMilestoneSprints,
} from "../milestones";
import { qk } from "../query-keys";
import type { SprintListItem } from "../types";
import { fetchBusinessUnitProjects } from "../units";

export interface WorkspaceSprintItem {
  sprint: SprintListItem;
  project: { id: number; title: string; active: boolean };
  milestone: { id: number; name: string; serial_number: string | null };
  category: SprintCategory;
  isRunning: boolean;
}

const MAX_CONCURRENT_MILESTONES = 6;

const CATEGORY_SORT_RANK: Record<SprintCategory, number> = {
  running: 0,
  overdue: 1,
  upcoming: 2,
  done: 3,
};

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      try {
        const value = await worker(items[current]!);
        results[current] = { status: "fulfilled", value };
      } catch (reason) {
        results[current] = { status: "rejected", reason };
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    () => runWorker(),
  );
  await Promise.all(workers);
  return results;
}

export async function fetchWorkspaceSprints(
  unitId: number,
  signal?: AbortSignal,
): Promise<WorkspaceSprintItem[]> {
  const projects = await fetchBusinessUnitProjects(unitId, undefined, signal);
  if (projects.length === 0) return [];

  const milestoneResults = await mapWithConcurrency(
    projects,
    MAX_CONCURRENT_MILESTONES,
    async (project) => ({
      project,
      milestones: await fetchProjectMilestones(
        unitId,
        project.id,
        undefined,
        signal,
      ),
    }),
  );

  const milestoneTargets = milestoneResults.flatMap((result) => {
    if (result.status !== "fulfilled") return [];
    const { project, milestones } = result.value;
    return milestones.map((milestone) => ({ project, milestone }));
  });

  if (milestoneTargets.length === 0) return [];

  const sprintResults = await mapWithConcurrency(
    milestoneTargets,
    MAX_CONCURRENT_MILESTONES,
    async ({ project, milestone }) => ({
      project,
      milestone,
      sprints: await fetchProjectMilestoneSprints(
        unitId,
        project.id,
        milestone.id,
        undefined,
        signal,
      ),
    }),
  );

  const items: WorkspaceSprintItem[] = [];
  for (const result of sprintResults) {
    if (result.status !== "fulfilled") continue;
    const { project, milestone, sprints } = result.value;
    for (const sprint of sprints) {
      const category = getSprintCategory(sprint);
      const isRunning =
        category === "running" ||
        (sprint.is_active && category === "overdue");
      items.push({
        sprint,
        project: { id: project.id, title: project.title, active: project.active },
        milestone: {
          id: milestone.id,
          name: milestone.name,
          serial_number: milestone.serial_number ?? null,
        },
        category,
        isRunning,
      });
    }
  }

  return items.sort((a, b) => {
    const rankDiff =
      CATEGORY_SORT_RANK[a.category] - CATEGORY_SORT_RANK[b.category];
    if (rankDiff !== 0) return rankDiff;
    const aEnd = a.sprint.end_date || "9999-12-31";
    const bEnd = b.sprint.end_date || "9999-12-31";
    return aEnd.localeCompare(bEnd);
  });
}

export function useWorkspaceSprints(unitId: number | undefined, enabled = true) {
  return useQuery({
    queryKey: qk.unitOverview(unitId ?? 0, "workspace-sprints"),
    queryFn: ({ signal }) => fetchWorkspaceSprints(unitId!, signal),
    enabled: enabled && unitId !== undefined && Number.isFinite(unitId) && unitId > 0,
  });
}
