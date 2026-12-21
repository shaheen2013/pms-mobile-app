import { describe, expect, jest, test } from "@jest/globals";
import { createApiClient, type ApiFetch } from "@/lib/api/client";
import {
  approveHoursEntries,
  fetchHoursEntriesPage,
  fetchHoursSummary,
  invoiceHoursEntries,
  returnHoursEntries,
} from "@/lib/api/hours";
import {
  fetchUnitClients,
  fetchUnitMemberships,
  fetchUnitRoles,
} from "@/lib/api/members-roles";
import {
  deleteFavorite,
  fetchFavoritesPage,
  fetchGlobalSearch,
  fetchTaskSearch,
  toggleFavorite,
} from "@/lib/api/search-favorites";
import {
  fetchPlaybooksPage,
  fetchTrashPage,
  fetchUnitActivityLogsPage,
  generateMeetingSummary,
  markPlaybookRead,
  restoreTrashTask,
  revealVaultCredential,
} from "@/lib/api/workspace-tools";
import {
  notificationDestination,
  updateNotificationPreferenceChannels,
} from "@/lib/api/notifications";
import type { Notification } from "@/lib/api/types/notifications";
import {
  formatShortAgo,
  parseRichNotificationText,
  sanitizeBlockNoteNotification,
} from "@/features/notifications/notification-format";

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });

const setup = (reply: unknown) => {
  const fetch = jest.fn<ApiFetch>(async () => json(reply));
  return {
    fetch,
    client: createApiClient({
      baseUrl: "https://api.example.test",
      getAccessToken: () => "test-token",
      fetch,
    }),
  };
};

describe("Phase 5 & 6 API parity", () => {
  test("global search, task search, and favorites endpoints match contract", async () => {
    const { client, fetch } = setup({ count: 1, results: [] });
    await fetchGlobalSearch("launch", undefined, client);
    expect(new URL(fetch.mock.calls[0][0]).pathname).toBe("/pms/global-search/");
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get("search")).toBe("launch");

    fetch.mockResolvedValueOnce(json([]));
    await fetchTaskSearch("bug", undefined, client);
    expect(new URL(fetch.mock.calls[1][0]).pathname).toBe("/pms/task-search/");

    fetch.mockResolvedValueOnce(json({ results: [], next: null }));
    await fetchFavoritesPage(null, "board", undefined, client);
    expect(new URL(fetch.mock.calls[2][0]).pathname).toBe("/pms/favorites/");

    fetch.mockResolvedValueOnce(json({ is_favorite: true, favorite: null }));
    await toggleFavorite({ content_type: "pms.project", target_id: 5 }, client);
    expect(new URL(fetch.mock.calls[3][0]).pathname).toBe("/pms/favorites/toggle/");

    fetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await deleteFavorite(9, client);
    expect(new URL(fetch.mock.calls[4][0]).pathname).toBe("/pms/favorites/9/");
    expect(fetch.mock.calls[4][1]?.method).toBe("DELETE");
  });

  test("hours summary, entries, approve, return, and invoice endpoints match contract", async () => {
    const { client, fetch } = setup({
      totals: { actual_minutes: 120, billable_minutes: 60, non_billable_minutes: 60, worked_days: 2 },
    });
    await fetchHoursSummary(3, { queue: "pending" }, undefined, client);
    expect(new URL(fetch.mock.calls[0][0]).pathname).toBe("/pms/3/hours/summary/");

    fetch.mockResolvedValueOnce(json({ results: [], next: null }));
    await fetchHoursEntriesPage(3, { queue: "pending" }, null, undefined, client);
    expect(new URL(fetch.mock.calls[1][0]).pathname).toBe("/pms/3/hours/entries/");

    fetch.mockResolvedValueOnce(json({ updated_count: 1 }));
    await approveHoursEntries(3, [10, 11], client);
    expect(new URL(fetch.mock.calls[2][0]).pathname).toBe("/pms/3/hours/entries/approve/");
    expect(JSON.parse(String(fetch.mock.calls[2][1]?.body))).toEqual({
      entry_ids: [10, 11],
    });

    fetch.mockResolvedValueOnce(json({ updated_count: 1 }));
    await returnHoursEntries(3, [10], "Need note", client);
    expect(new URL(fetch.mock.calls[3][0]).pathname).toBe("/pms/3/hours/entries/return/");

    fetch.mockResolvedValueOnce(json({ updated_count: 1 }));
    await invoiceHoursEntries(3, [10], "INV-001", client);
    expect(new URL(fetch.mock.calls[4][0]).pathname).toBe("/pms/3/hours/entries/invoice/");
  });

  test("unit memberships, roles, and clients endpoints match contract", async () => {
    const { client, fetch } = setup({ results: [], next: null });
    await fetchUnitMemberships(4, client);
    expect(new URL(fetch.mock.calls[0][0]).pathname).toBe("/business-unit/4/memberships/");

    fetch.mockResolvedValueOnce(json([]));
    await fetchUnitRoles(4, undefined, client);
    expect(new URL(fetch.mock.calls[1][0]).pathname).toBe("/business-unit/4/roles/");

    fetch.mockResolvedValueOnce(json({ results: [], next: null }));
    await fetchUnitClients(4, "client_user", client);
    expect(new URL(fetch.mock.calls[2][0]).pathname).toBe("/business-unit/4/client-memberships/");
  });

  test("trash, vault reveal, playbooks, activity logs, and meetings match contract", async () => {
    const { client, fetch } = setup({ results: [], next: null });
    await fetchTrashPage(null, undefined, client);
    expect(new URL(fetch.mock.calls[0][0]).pathname).toBe("/pms/trash/");

    fetch.mockResolvedValueOnce(json({}));
    await restoreTrashTask(77, client);
    expect(new URL(fetch.mock.calls[1][0]).pathname).toBe("/pms/trash/77/restore/");

    fetch.mockResolvedValueOnce(
      json({
        status: "ok",
        credential: { id: 5, service_label: "AWS", details: "secret-key" },
      }),
    );
    const revealed = await revealVaultCredential(2, 5, client);
    expect(revealed.details).toBe("secret-key");
    expect(new URL(fetch.mock.calls[2][0]).pathname).toBe("/pms/2/credentials/5/reveal/");

    fetch.mockResolvedValueOnce(json({ results: [], next: null }));
    await fetchPlaybooksPage(2, "deploy", null, undefined, client);
    expect(new URL(fetch.mock.calls[3][0]).pathname).toBe("/pms/2/playbooks/");

    fetch.mockResolvedValueOnce(json({}));
    await markPlaybookRead(2, 12, client);
    expect(new URL(fetch.mock.calls[4][0]).pathname).toBe("/pms/2/playbooks/12/mark-read/");

    fetch.mockResolvedValueOnce(json({ results: [], next: null }));
    await fetchUnitActivityLogsPage(2, 9, null, undefined, client);
    expect(new URL(fetch.mock.calls[5][0]).pathname).toBe("/business-unit/2/activity-logs/");
    expect(new URL(fetch.mock.calls[5][0]).searchParams.get("project")).toBe("9");

    fetch.mockResolvedValueOnce(json({ id: 33, summary: "Done" }));
    await generateMeetingSummary(2, 9, 33, client);
    expect(new URL(fetch.mock.calls[6][0]).pathname).toBe(
      "/pms/2/projects/9/pms-meetings/33/generate-summary/",
    );
  });

  test("notification deep-links, rich text parser, relative time, and channels work", async () => {
    const meetingNotif = {
      id: 1,
      object_id: 12,
      notification_type: "meeting_scheduled",
      content_object_summary: null,
      payload: { meeting: { project_id: 5 } },
    } as unknown as Notification;
    expect(notificationDestination(meetingNotif)).toEqual({
      pathname: "/meetings/[meetingId]",
      params: { meetingId: "12", projectId: "5" },
    });

    const playbookNotif = {
      id: 2,
      object_id: 8,
      notification_type: "playbook_published",
      content_object_summary: null,
      payload: {},
    } as unknown as Notification;
    expect(notificationDestination(playbookNotif)).toEqual({
      pathname: "/playbooks",
    });

    const blockerNotif = {
      id: 3,
      object_id: 41,
      notification_type: "custom",
      content_object_summary: { id: 1, type: "blocker", title: "API blocked" },
      payload: {},
    } as unknown as Notification;
    expect(notificationDestination(blockerNotif)).toEqual({
      pathname: "/blockers/[blockerId]",
      params: { blockerId: "41" },
    });

    expect(
      parseRichNotificationText(
        "Hello **Solyman**, ping @[Ada Lovelace](membership:9) now",
      ),
    ).toEqual([
      { text: "Hello ", kind: "plain" },
      { text: "Solyman", kind: "bold" },
      { text: ", ping ", kind: "plain" },
      { text: "@Ada Lovelace", kind: "mention" },
      { text: " now", kind: "plain" },
    ]);

    expect(
      sanitizeBlockNoteNotification(
        'Md. Faysal Ahmmad commented: "[{"id":"767283f2","type":"paragraph","props":{"bac...',
      ),
    ).toBe("Md. Faysal Ahmmad commented");

    expect(
      sanitizeBlockNoteNotification(
        'Md. Faysal Ahmmad commented: "[{"id":"1","type":"paragraph","content":[{"type":"text","text":"Looks great!"}]}]"',
      ),
    ).toBe('Md. Faysal Ahmmad commented: "Looks great!"');

    const now = Date.parse("2026-12-10T10:00:00Z");
    expect(formatShortAgo("2026-12-10T09:59:40Z", now)).toBe("now");
    expect(formatShortAgo("2026-12-10T09:45:00Z", now)).toBe("15m");
    expect(formatShortAgo("2026-12-10T07:00:00Z", now)).toBe("3h");

    const { client, fetch } = setup({ id: 4, channels: ["in_app"] });
    await updateNotificationPreferenceChannels(4, ["in_app"], "user", client);
    expect(new URL(fetch.mock.calls[0][0]).pathname).toBe(
      "/pms/notification-preferences/4/",
    );
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      channels: ["in_app"],
    });
  });
});
