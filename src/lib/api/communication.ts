import { parseRichTextBlocks, richBlocksToPlainText } from "@/lib/rich-text";
import { apiClient } from "./authenticated-client";
import { resolveMediaUrl } from "./config";
import type { ApiRequestClient } from "./pagination";
import { requestAll, requestPage } from "./pages";
import { appendUpload, type UploadFile } from "./uploads";
import type {
  Channel,
  ChannelMember,
  CreateChannelInput,
  UpdateChannelInput,
} from "./types/communication";

export interface ApiMessage {
  id: number;
  parent_id: number | null;
  sender: { id: number; full_name: string; image: string | null } | null;
  body: string;
  edited: boolean;
  edited_at?: string | null;
  is_deleted?: boolean;
  created_at: string;
  files?: { id: number; file: string; filename: string }[] | null;
  liked_by?: { id: number; full_name: string; image: string | null }[] | null;
  liked_by_me?: boolean | null;
  total_replies?: number | null;
}

type ApiChannel = Omit<Channel, "visibility"> & {
  channel_type: Channel["visibility"];
};
const channelsPath = "/communications/projects/{projectId}/channels/";
const messagesPath = "/communications/channels/{channelId}/messages/";
const toChannel = ({ channel_type, ...channel }: ApiChannel): Channel => ({
  ...channel,
  visibility: channel_type,
  unread_count: channel.unread_count ?? 0,
});

export async function fetchChannels(
  projectId: number,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<Channel[]> {
  return (
    await requestAll<ApiChannel>(
      { method: "GET", path: channelsPath },
      { path: { projectId }, signal },
      client,
    )
  ).map(toChannel);
}

export async function createChannel(
  projectId: number,
  { visibility, ...input }: CreateChannelInput,
  client: ApiRequestClient = apiClient,
): Promise<Channel> {
  return toChannel(
    (await client.request(
      { method: "POST", path: channelsPath },
      { path: { projectId }, body: { ...input, channel_type: visibility } },
    )) as ApiChannel,
  );
}

export async function updateChannel(
  projectId: number,
  channelId: number,
  input: UpdateChannelInput,
  client: ApiRequestClient = apiClient,
): Promise<Channel> {
  return toChannel(
    (await client.request(
      { method: "PATCH", path: `${channelsPath}{channelId}/` },
      { path: { projectId, channelId }, body: input },
    )) as ApiChannel,
  );
}

export async function deleteChannel(
  projectId: number,
  channelId: number,
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(
    { method: "DELETE", path: `${channelsPath}{channelId}/` },
    { path: { projectId, channelId } },
  );
}

type MemberRow = {
  id: number | null;
  user_id: number;
  employee_id: number | null;
  full_name: string;
  image: string | null;
};
export async function fetchChannelMembers(
  projectId: number,
  channelId: number,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<ChannelMember[]> {
  const rows = await requestAll<MemberRow>(
    { method: "GET", path: `${channelsPath}{channelId}/members/` },
    { path: { projectId, channelId }, signal },
    client,
  );
  return rows.map((m) => ({
    id: m.user_id,
    membership_id: m.id,
    employee_id: m.employee_id ?? undefined,
    name: m.full_name,
    avatar_url: m.image,
    is_me: false,
  }));
}

export async function addChannelMember(
  projectId: number,
  channelId: number,
  userId: number,
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(
    { method: "POST", path: `${channelsPath}{channelId}/members/` },
    { path: { projectId, channelId }, body: { user_id: userId } },
  );
}

export async function removeChannelMember(
  projectId: number,
  channelId: number,
  membershipId: number,
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(
    {
      method: "DELETE",
      path: `${channelsPath}{channelId}/members/{membershipId}/`,
    },
    { path: { projectId, channelId, membershipId } },
  );
}

export function fetchMessages(
  channelId: number,
  next: string | null = null,
  parentId?: number,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
) {
  return requestPage<ApiMessage>(
    {
      method: "GET",
      path: parentId ? `${messagesPath}children/{parentId}/` : messagesPath,
    },
    { path: { channelId, ...(parentId ? { parentId } : {}) }, signal },
    next,
    client,
  );
}

/**
 * Resolves a communication file path to a full URL. The communication API
 * sometimes returns bare relative paths (`communications/img.png`) without a
 * leading `/media/` prefix.
 */
export function resolveChannelFileUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(?:https?:\/\/|data:|file:\/\/|\/)/i.test(trimmed)) {
    return resolveMediaUrl(trimmed);
  }
  return resolveMediaUrl(`/media/${trimmed}`);
}

export async function searchChannelMessages(
  channelId: number,
  search: string,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<ApiMessage[]> {
  const needle = search.trim().toLowerCase();
  if (!needle) return [];
  const page = await requestPage<ApiMessage>(
    { method: "GET", path: messagesPath },
    { path: { channelId }, query: { search: search.trim() }, signal },
    null,
    client,
  );
  // Filter against extracted plain text so BlockNote JSON keys don't false-match.
  return page.results.filter((msg) => {
    if (msg.is_deleted) return false;
    const text = messageText(msg.body ?? "").toLowerCase();
    if (text.includes(needle)) return true;
    return (msg.files ?? []).some((file) =>
      file.filename.toLowerCase().includes(needle),
    );
  });
}

export async function uploadChannelFile(
  channelId: number,
  file: UploadFile,
  signal?: AbortSignal,
  client: ApiRequestClient = apiClient,
): Promise<number> {
  const form = new FormData();
  appendUpload(form, "files", file);
  const result = await client.request(
    { method: "POST", path: `${messagesPath}files/` },
    { path: { channelId }, body: form, signal, timeoutMs: 120_000 },
  );
  const id = (result as { file_ids: number[] }).file_ids?.[0];
  if (!id) throw new Error("The server did not return an uploaded file.");
  return id;
}

export async function deleteChannelFiles(
  channelId: number,
  fileIds: number[],
  client: ApiRequestClient = apiClient,
): Promise<void> {
  await client.request(
    { method: "DELETE", path: `${messagesPath}files/delete/` },
    { path: { channelId }, body: { file_ids: fileIds } },
  );
}

// The web composer stores block JSON. Render its text on mobile while keeping
// older plain-text messages readable and never showing raw editor JSON.
export function messageText(body: string): string {
  const blocks = parseRichTextBlocks(body);
  if (blocks) {
    return richBlocksToPlainText(blocks).trim();
  }
  try {
    const parsed: unknown = JSON.parse(body);
    const read = (node: unknown): string => {
      if (typeof node === "string") return node;
      if (Array.isArray(node)) return node.map(read).join("");
      if (!node || typeof node !== "object") return "";
      const value = node as Record<string, unknown>;
      if (typeof value.text === "string") return value.text;
      if (
        value.type === "mention" &&
        value.props &&
        typeof value.props === "object"
      ) {
        const props = value.props as {
          name?: string;
          label?: string;
          full_name?: string;
        };
        return `@${props.name ?? props.full_name ?? props.label ?? ""}`;
      }
      return (
        read(value.content ?? value.blocks ?? "") +
        read(value.children ?? "") +
        (value.type === "paragraph" ? "\n" : "")
      );
    };
    return typeof parsed === "object" && parsed ? read(parsed).trim() : body;
  } catch {
    return body;
  }
}
