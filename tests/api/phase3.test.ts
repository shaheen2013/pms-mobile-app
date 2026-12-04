import { describe, expect, jest, test } from "@jest/globals";

import {
  createBlocker,
  fetchBlocker,
  fetchBlockerCounts,
  fetchBlockers,
  resolveBlockerName,
  runBlockerAction,
} from "@/lib/api/blockers";
import {
  createBoard,
  createBoardColumn,
  createBoardTask,
  createBoardTaskComment,
  deleteBoard,
  deleteBoardColumn,
  deleteBoardTask,
  fetchAllBoards,
  fetchBoardMembers,
  fetchBoardsOverviewStats,
  fetchBoardTasks,
  toggleBoardTaskCommentReaction,
  updateBoardTask,
} from "@/lib/api/boards";
import { ApiError, createApiClient, type ApiFetch } from "@/lib/api/client";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Phase 3 SBU Boards & Blockers APIs", () => {
  test("boards CRUD, columns, and board task move/delete", async () => {
    const fetcher = jest.fn<ApiFetch>(async (url, init) => {
      const s = String(url);
      if (s.includes("/sbu-boards/") && init?.method === "GET") {
        return jsonResponse({
          count: 1,
          next: null,
          previous: null,
          results: [{ id: 10, name: "Engineering Board", visibility: "sbu" }],
        });
      }
      if (s.endsWith("/sbu-boards/") && init?.method === "POST") {
        return jsonResponse(
          { id: 11, name: "QA Board", visibility: "sbu" },
          201,
        );
      }
      if (s.includes("/columns/") && !s.includes("/tasks/")) {
        return jsonResponse({
          count: 2,
          next: null,
          previous: null,
          results: [
            { id: 100, name: "Todo", color: "#94a3b8" },
            { id: 101, name: "Done", color: "#22c55e" },
          ],
        });
      }
      if (s.endsWith("/columns/100/tasks/") && init?.method === "GET") {
        return jsonResponse([{ id: 50, column: 100, title: "Fix crash" }]);
      }
      if (s.endsWith("/columns/101/tasks/") && init?.method === "GET") {
        return jsonResponse([]);
      }
      if (s.endsWith("/columns/100/tasks/") && init?.method === "POST") {
        return jsonResponse({ id: 51, column: 100, title: "New card" }, 201);
      }
      if (s.endsWith("/tasks/50/update_task/") && init?.method === "PATCH") {
        return jsonResponse({ id: 50, column: 101, title: "Fix crash" });
      }
      if (s.endsWith("/tasks/51/delete/") && init?.method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected URL: ${s}`);
    });

    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: fetcher,
    });

    const boards = await fetchAllBoards(1, client);
    expect(boards[0].name).toBe("Engineering Board");

    const createdBoard = await createBoard(
      1,
      { name: "QA Board", visibility: "sbu" },
      client,
    );
    expect(createdBoard.id).toBe(11);

    const tasks = await fetchBoardTasks(1, 10, client);
    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toBe("Fix crash");

    const newCard = await createBoardTask(
      1,
      10,
      100,
      { title: "New card" },
      client,
    );
    expect(newCard.id).toBe(51);

    const moved = await updateBoardTask(
      1,
      10,
      100,
      50,
      { column: 101 },
      client,
    );
    expect(moved.column).toBe(101);

    await expect(
      deleteBoardTask(1, 10, 100, 51, client),
    ).resolves.toBeUndefined();
  });

  test("blockers list, counts, create, detail, and resolve/reopen actions", async () => {
    const fetcher = jest.fn<ApiFetch>(async (url, init) => {
      const s = String(url);
      if (s.includes("/blockers/counts/")) {
        return jsonResponse({ open: 2, resolved: 5 });
      }
      if (s.endsWith("/blockers/?view=open") && init?.method === "GET") {
        return jsonResponse([{ id: 7, title: "DB access", status: "open" }]);
      }
      if (s.endsWith("/blockers/") && init?.method === "POST") {
        return jsonResponse({ id: 8, title: "VPN", status: "open" }, 201);
      }
      if (s.endsWith("/blockers/7/") && init?.method === "GET") {
        return jsonResponse({
          id: 7,
          title: "DB access",
          status: "open",
          needed: "Grant staging role",
        });
      }
      if (s.endsWith("/blockers/7/resolve/") && init?.method === "POST") {
        expect(JSON.parse(String(init.body))).toEqual({ confirm: true, note: "Done" });
        return jsonResponse({ id: 7, title: "DB access", status: "resolved" });
      }
      throw new Error(`Unexpected URL: ${s}`);
    });

    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: fetcher,
    });

    expect(resolveBlockerName({ full_name: "Solyman" })).toBe("Solyman");
    expect(resolveBlockerName("Admin")).toBe("Admin");
    expect(resolveBlockerName(null)).toBe("");

    const counts = await fetchBlockerCounts(1, client);
    expect(counts.open).toBe(2);

    const list = await fetchBlockers(1, "open", client);
    expect(list[0].title).toBe("DB access");

    const created = await createBlocker(
      1,
      { title: "VPN", description: "", needed: "Credentials", scope: "sbu" },
      client,
    );
    expect(created.id).toBe(8);

    const detail = await fetchBlocker(1, 7, client);
    expect(detail.needed).toBe("Grant staging role");

    const resolved = await runBlockerAction(
      1,
      7,
      { kind: "resolve", body: { confirm: true, note: "Done" } },
      client,
    );
    expect(resolved.status).toBe("resolved");
  });

  test("cancels requests cleanly on AbortSignal", async () => {
    const fetcher = jest.fn<ApiFetch>();
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: fetcher,
    });
    const controller = new AbortController();
    controller.abort();

    await expect(
      fetchBlockers(1, "all", client, controller.signal),
    ).rejects.toMatchObject({ kind: "cancelled" } satisfies Partial<ApiError>);
    expect(fetcher).not.toHaveBeenCalled();
  });

  test("handles board stats, columns CRUD, members, comments, and reactions", async () => {
    const fetcher = jest.fn<ApiFetch>(async (url, init) => {
      const s = String(url);
      if (s.endsWith("/overview/stats/")) {
        return jsonResponse({
          total_boards: 3,
          total_tasks: 25,
          overdue_tasks: 2,
        });
      }
      if (s.endsWith("/sbu-boards/10/members/")) {
        return jsonResponse([
          { id: 1, role: "owner", user: { full_name: "Solyman" } },
        ]);
      }
      if (s.endsWith("/10/columns/") && init?.method === "POST") {
        return jsonResponse({ id: 200, name: "Review", color: "#0058CC" }, 201);
      }
      if (s.endsWith("/10/columns/200/") && init?.method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      if (s.endsWith("/tasks/50/comments/") && init?.method === "POST") {
        expect(init?.body).toBeInstanceOf(FormData);
        return jsonResponse({ id: 300, body: "Nice!" }, 201);
      }
      if (s.endsWith("/comments/300/reactions/") && init?.method === "POST") {
        return new Response(null, { status: 204 });
      }
      if (s.endsWith("/sbu-boards/10/") && init?.method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected URL: ${s}`);
    });

    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: fetcher,
    });

    const stats = await fetchBoardsOverviewStats(1, client);
    expect(stats.total_boards).toBe(3);

    const members = await fetchBoardMembers(1, 10, client);
    expect(members[0].role).toBe("owner");

    const col = await createBoardColumn(
      1,
      10,
      { name: "Review", category: 1 },
      client,
    );
    expect(col.id).toBe(200);

    await expect(
      deleteBoardColumn(1, 10, 200, client),
    ).resolves.toBeUndefined();

    const comment = await createBoardTaskComment(
      1,
      10,
      100,
      50,
      { body: "Nice!" },
      client,
    );
    expect(comment.id).toBe(300);

    await expect(
      toggleBoardTaskCommentReaction(1, 10, 50, 300, "like", client),
    ).resolves.toBeUndefined();

    await expect(deleteBoard(1, 10, client)).resolves.toBeUndefined();
  });
});
