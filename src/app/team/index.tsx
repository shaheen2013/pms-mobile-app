import { useLocalSearchParams } from "expo-router";
import {
  Building2,
  Check,
  ChevronRight,
  Crown,
  FolderKanban,
  Lock,
  Mail,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { ScrollView as GestureScrollView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { resolveMediaUrl } from "@/lib/api/config";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import {
  useUnitClients,
  useUnitMemberships,
  useUnitRoles,
} from "@/lib/api/hooks/use-members-roles";
import { useUnitPermissions } from "@/lib/api/hooks/use-permissions";
import type {
  UnitClientMembership,
  UnitMembership,
  UnitRole,
} from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type TeamTab = "members" | "roles" | "clients";

const AVATAR_TONES = [
  { bg: "bg-pastel-info", text: "text-primary" },
  { bg: "bg-pastel-planning", text: "text-planning" },
  { bg: "bg-pastel-success", text: "text-success" },
  { bg: "bg-pastel-warning", text: "text-warning" },
] as const;

function avatarToneFor(seed: number | string) {
  const value =
    typeof seed === "number"
      ? seed
      : Array.from(seed).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return AVATAR_TONES[Math.abs(value) % AVATAR_TONES.length];
}

function initialsFor(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

function extractPermissionRawString(raw: unknown): string {
  if (typeof raw === "string") return raw.trim();
  if (raw && typeof raw === "object") {
    const obj = raw as {
      condition?: unknown;
      codename?: unknown;
      name?: unknown;
      label?: unknown;
      app_label?: unknown;
    };
    const code =
      typeof obj.condition === "string"
        ? obj.condition
        : typeof obj.codename === "string"
          ? obj.codename
          : typeof obj.name === "string"
            ? obj.name
            : typeof obj.label === "string"
              ? obj.label
              : "";
    const app = typeof obj.app_label === "string" ? obj.app_label : "";
    if (app && code && !code.includes(".")) {
      return `${app}.${code}`;
    }
    return code.trim();
  }
  return String(raw ?? "").trim();
}

function formatHumanLabel(str: string): string {
  return str
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

interface GroupedPermissionSection {
  module: string;
  items: { key: string; label: string }[];
}

function groupPermissionsByModule(
  permissions: unknown[],
  filterQuery: string,
): GroupedPermissionSection[] {
  const q = filterQuery.trim().toLowerCase();
  const groups = new Map<string, { key: string; label: string }[]>();

  permissions.forEach((perm, idx) => {
    const rawStr = extractPermissionRawString(perm);
    if (!rawStr) return;

    let moduleName = "General";
    let actionPart = rawStr;

    if (rawStr.includes(".")) {
      const [app, ...rest] = rawStr.split(".");
      moduleName = formatHumanLabel(app || "General");
      actionPart = rest.join(" ");
    } else if (
      typeof perm === "object" &&
      perm !== null &&
      typeof (perm as { content_type?: { app_label?: unknown } }).content_type
        ?.app_label === "string"
    ) {
      moduleName = formatHumanLabel(
        String(
          (perm as { content_type: { app_label: string } }).content_type
            .app_label,
        ),
      );
    }

    const label = formatHumanLabel(actionPart);
    if (!label) return;

    if (
      q &&
      !label.toLowerCase().includes(q) &&
      !moduleName.toLowerCase().includes(q)
    ) {
      return;
    }

    const key =
      typeof perm === "string"
        ? `${perm}-${idx}`
        : String(
            (perm as { id?: number | string; codename?: string }).id ??
              (perm as { codename?: string }).codename ??
              `${rawStr}-${idx}`,
          );

    const existing = groups.get(moduleName) ?? [];
    existing.push({ key, label });
    groups.set(moduleName, existing);
  });

  return [...groups.entries()].map(([module, items]) => ({
    module,
    items,
  }));
}

function resolveTeamTab(raw?: string): TeamTab {
  if (raw === "members" || raw === "roles" || raw === "clients") {
    return raw;
  }
  return "members";
}

export default function TeamScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const unitId = Number(selectedWorkspace.id);
  const [tabState, setTabState] = useState<{
    param?: string;
    value?: TeamTab;
  }>({});
  const [search, setSearch] = useState("");
  const [selectedMember, setSelectedMember] = useState<UnitMembership | null>(
    null,
  );
  const [selectedRole, setSelectedRole] = useState<UnitRole | null>(null);
  const [rolePermSearch, setRolePermSearch] = useState("");
  const [selectedClient, setSelectedClient] =
    useState<UnitClientMembership | null>(null);

  const me = useCurrentEmployee();
  const { can, isReady } = useUnitPermissions(unitId);

  const canMembers =
    !isReady || can("business_unit.view_businessunitmembership");
  const canRoles = !isReady || can("business_unit.view_businessunitrole");
  const canClients =
    !isReady ||
    can("pms.view_clientuser") ||
    can("pms.view_onboardclientuser");

  const requestedTab =
    tabState.param === params.tab && tabState.value
      ? tabState.value
      : resolveTeamTab(params.tab);
  const tab: TeamTab =
    requestedTab === "members" && !canMembers
      ? canRoles
        ? "roles"
        : canClients
          ? "clients"
          : "members"
      : requestedTab === "roles" && !canRoles
        ? canMembers
          ? "members"
          : canClients
            ? "clients"
            : "roles"
        : requestedTab === "clients" && !canClients
          ? canMembers
            ? "members"
            : canRoles
              ? "roles"
              : "clients"
          : requestedTab;
  const setTab = (next: TeamTab) =>
    setTabState({ param: params.tab, value: next });

  const memberships = useUnitMemberships(unitId, canMembers);
  const roles = useUnitRoles(unitId, canRoles);
  const clients = useUnitClients(unitId, "client_user", canClients);

  const query = search.trim().toLowerCase();

  const filteredMembers = useMemo(
    () =>
      (memberships.data ?? []).filter(
        (m) =>
          !query ||
          `${m.member.full_name} ${m.member.email} ${m.role?.name ?? ""}`
            .toLowerCase()
            .includes(query),
      ),
    [memberships.data, query],
  );

  const filteredRoles = useMemo(
    () =>
      (roles.data ?? []).filter(
        (r) =>
          !query ||
          `${r.name} ${r.description}`.toLowerCase().includes(query),
      ),
    [roles.data, query],
  );

  const filteredClients = useMemo(
    () =>
      (clients.data ?? []).filter(
        (c) =>
          !query ||
          `${c.member.name} ${c.member.email ?? ""} ${c.role?.name ?? ""}`
            .toLowerCase()
            .includes(query),
      ),
    [clients.data, query],
  );

  const groupedRolePermissions = useMemo(() => {
    if (!selectedRole) return [];
    return groupPermissionsByModule(
      selectedRole.permissions ?? [],
      rolePermSearch,
    );
  }, [selectedRole, rolePermSearch]);

  const tabs: {
    key: TeamTab;
    label: string;
    count?: number;
    visible: boolean;
  }[] = [
    {
      key: "members",
      label: "Members",
      count: memberships.data ? memberships.data.length : undefined,
      visible: canMembers,
    },
    {
      key: "roles",
      label: "Roles",
      count: roles.data ? roles.data.length : undefined,
      visible: canRoles,
    },
    {
      key: "clients",
      label: "Clients",
      count: clients.data ? clients.data.length : undefined,
      visible: canClients,
    },
  ];

  const visibleTabs = tabs.filter((t) => t.visible);

  const activeCount =
    tab === "members"
      ? filteredMembers.length
      : tab === "roles"
        ? filteredRoles.length
        : filteredClients.length;

  const sectionLabel =
    tab === "members"
      ? "Workspace Members"
      : tab === "roles"
        ? "Workspace Roles"
        : "Client Portal Access";

  return (
    <FeatureScreen
      title="Team & Access"
      subtitle={selectedWorkspace.name || "Members, roles & client access"}
    >
      {/* Top Sticky Tab Bar */}
      {visibleTabs.length > 1 ? (
        <View className="h-12 w-full flex-row border-b border-border bg-card px-2">
          {visibleTabs.map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setTab(t.key)}
                className="relative h-full flex-1 items-center justify-center px-1"
              >
                <View className="flex-row items-center justify-center gap-1.5">
                  <Text
                    numberOfLines={1}
                    className={
                      active
                        ? "text-sm font-bold text-foreground"
                        : "text-sm font-medium text-muted-foreground"
                    }
                  >
                    {t.label}
                  </Text>
                  {t.count !== undefined ? (
                    <View
                      className={cn(
                        "min-w-5 items-center justify-center overflow-hidden rounded-[999px] px-1.5 py-0.5",
                        active ? "bg-pastel-info" : "bg-muted",
                      )}
                    >
                      <Text
                        className={cn(
                          "text-micro font-bold leading-none",
                          active ? "text-primary" : "text-muted-foreground",
                        )}
                      >
                        {t.count > 99 ? "99+" : t.count}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {active ? (
                  <View
                    pointerEvents="none"
                    className="absolute inset-x-0 bottom-0 h-[2.5px] bg-primary"
                  />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-4 pt-4"
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 16) + 28,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={
              memberships.isRefetching ||
              roles.isRefetching ||
              clients.isRefetching
            }
            onRefresh={() => {
              if (tab === "members") void memberships.refetch();
              else if (tab === "roles") void roles.refetch();
              else void clients.refetch();
            }}
          />
        }
      >
        {/* Sleek Search Bar */}
        <View className="h-11 flex-row items-center gap-2.5 rounded-2xl border border-border/80 bg-card px-3.5 shadow-2xs shadow-black/5">
          <Icon as={Search} size={16} className="text-muted-foreground" />
          <Input
            accessibilityLabel="Search team directory"
            placeholder={
              tab === "members"
                ? "Search members by name, email, or role..."
                : tab === "roles"
                  ? "Search roles & permissions..."
                  : "Search clients..."
            }
            value={search}
            onChangeText={setSearch}
            className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
          />
          {search.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearch("")}
              className="size-6 items-center justify-center rounded-full bg-secondary active:bg-secondary/70"
            >
              <Icon as={X} size={12} className="text-muted-foreground" />
            </Pressable>
          ) : null}
        </View>

        {/* Subtle Section Header with Workspace Context & Count */}
        <View className="flex-row items-center justify-between px-0.5">
          <View className="flex-row items-center gap-1.5">
            <Icon as={Building2} size={13} className="text-muted-foreground" />
            <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {sectionLabel}
            </Text>
          </View>
          <View className="overflow-hidden rounded-[999px] bg-pastel-info px-2.5 py-0.5">
            <Text className="text-micro font-bold text-primary">
              {activeCount} total
            </Text>
          </View>
        </View>

        {/* Members Tab */}
        {tab === "members" ? (
          <View className="gap-3">
            <ApiFeedback
              error={memberships.error}
              loading={memberships.isLoading}
              skeletonVariant="cards"
              onRetry={() => void memberships.refetch()}
            />
            {!memberships.isLoading &&
            !memberships.error &&
            filteredMembers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No members found"
                description={
                  query
                    ? "Try adjusting your search query."
                    : "No workspace members available yet."
                }
              />
            ) : null}
            {filteredMembers.length > 0 ? (
              <View className="overflow-hidden rounded-2xl border border-border/75 bg-card shadow-xs shadow-black/5">
                {filteredMembers.map((item, idx) => {
                  const tone = avatarToneFor(item.id);
                  const isYou =
                    Boolean(me.data?.email) &&
                    Boolean(item.member.email) &&
                    item.member.email.toLowerCase() ===
                      me.data?.email?.toLowerCase();
                  const roleName = item.role?.name ?? "Member";
                  const isOwner = item.role?.is_ownership;

                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityLabel={`View member ${item.member.full_name}`}
                      onPress={() => setSelectedMember(item)}
                      className={cn(
                        "flex-row items-center gap-3.5 px-4 py-3.5 active:bg-secondary/45",
                        idx > 0 && "border-t border-border/50",
                      )}
                    >
                      <Avatar
                        alt={item.member.full_name}
                        className="size-12 shrink-0"
                      >
                        {resolveMediaUrl(item.member.image) ? (
                          <AvatarImage
                            source={{
                              uri: resolveMediaUrl(item.member.image)!,
                            }}
                          />
                        ) : null}
                        <AvatarFallback className={tone.bg}>
                          <Text className={cn("text-sm font-bold", tone.text)}>
                            {initialsFor(item.member.full_name)}
                          </Text>
                        </AvatarFallback>
                      </Avatar>

                      <View className="min-w-0 flex-1 gap-1">
                        <View className="flex-row items-center gap-1.5">
                          <Text
                            numberOfLines={2}
                            className="shrink text-sm font-bold leading-snug text-foreground"
                          >
                            {item.member.full_name}
                          </Text>
                          {isYou ? (
                            <View className="shrink-0 overflow-hidden rounded-md bg-pastel-info px-1.5 py-0.5">
                              <Text className="text-micro font-bold text-primary">
                                You
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        <Text
                          numberOfLines={1}
                          className="text-xs text-muted-foreground"
                        >
                          {item.member.email}
                        </Text>

                        <View className="mt-0.5 flex-row flex-wrap items-center gap-1.5">
                          <View
                            className={cn(
                              "flex-row items-center gap-1 overflow-hidden rounded-[999px] px-2.5 py-0.5",
                              isOwner ? "bg-pastel-warning" : "bg-pastel-info",
                            )}
                          >
                            <Icon
                              as={isOwner ? Crown : ShieldCheck}
                              size={10}
                              className={
                                isOwner ? "text-warning" : "text-primary"
                              }
                            />
                            <Text
                              numberOfLines={1}
                              className={cn(
                                "text-micro font-bold",
                                isOwner ? "text-warning" : "text-primary",
                              )}
                            >
                              {roleName}
                            </Text>
                          </View>

                          {!item.is_active ? (
                            <View className="overflow-hidden rounded-[999px] bg-secondary px-2 py-0.5">
                              <Text className="text-micro font-semibold text-muted-foreground">
                                Inactive
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>

                      <View className="size-7 shrink-0 items-center justify-center rounded-full bg-secondary/70">
                        <Icon
                          as={ChevronRight}
                          size={15}
                          className="text-muted-foreground"
                        />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Roles Tab */}
        {tab === "roles" ? (
          <View className="gap-3">
            <ApiFeedback
              error={roles.error}
              loading={roles.isLoading}
              skeletonVariant="cards"
              onRetry={() => void roles.refetch()}
            />
            {!roles.isLoading &&
            !roles.error &&
            filteredRoles.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="No roles found"
                description="No roles matched your filter."
              />
            ) : null}
            {filteredRoles.length > 0 ? (
              <View className="overflow-hidden rounded-2xl border border-border/75 bg-card shadow-xs shadow-black/5">
                {filteredRoles.map((role, idx) => {
                  const description = role.description?.trim();

                  return (
                    <Pressable
                      key={role.id}
                      accessibilityRole="button"
                      accessibilityLabel={`View role ${role.name}`}
                      onPress={() => {
                        setRolePermSearch("");
                        setSelectedRole(role);
                      }}
                      className={cn(
                        "flex-row items-center gap-3.5 px-4 py-3.5 active:bg-secondary/45",
                        idx > 0 && "border-t border-border/50",
                      )}
                    >
                      <View
                        className={cn(
                          "size-11 shrink-0 items-center justify-center rounded-2xl",
                          role.is_ownership
                            ? "bg-pastel-warning"
                            : "bg-pastel-info",
                        )}
                      >
                        <Icon
                          as={role.is_ownership ? Crown : ShieldCheck}
                          size={19}
                          className={
                            role.is_ownership ? "text-warning" : "text-primary"
                          }
                        />
                      </View>

                      <View className="min-w-0 flex-1 gap-1">
                        <View className="flex-row items-center gap-1.5">
                          <Text
                            numberOfLines={2}
                            className="shrink text-sm font-bold leading-snug text-foreground"
                          >
                            {role.name}
                          </Text>
                          {role.is_ownership ? (
                            <View className="shrink-0 overflow-hidden rounded-md bg-pastel-warning px-1.5 py-0.5">
                              <Text className="text-micro font-bold text-warning">
                                Owner
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {description ? (
                          <Text
                            numberOfLines={2}
                            className="text-xs leading-4 text-muted-foreground"
                          >
                            {description}
                          </Text>
                        ) : null}

                        <View className="mt-0.5 flex-row items-center gap-1.5">
                          <View className="overflow-hidden rounded-[999px] bg-secondary px-2.5 py-0.5">
                            <Text className="text-micro font-bold text-foreground">
                              {role.permissions.length}{" "}
                              {role.permissions.length === 1
                                ? "permission"
                                : "permissions"}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <View className="size-7 shrink-0 items-center justify-center rounded-full bg-secondary/70">
                        <Icon
                          as={ChevronRight}
                          size={15}
                          className="text-muted-foreground"
                        />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Clients Tab */}
        {tab === "clients" ? (
          <View className="gap-3">
            <ApiFeedback
              error={clients.error}
              loading={clients.isLoading}
              skeletonVariant="cards"
              onRetry={() => void clients.refetch()}
            />
            {!clients.isLoading &&
            !clients.error &&
            filteredClients.length === 0 ? (
              <EmptyState
                icon={UserCheck}
                title="No clients found"
                description="No client memberships matched your filter."
              />
            ) : null}
            {filteredClients.length > 0 ? (
              <View className="overflow-hidden rounded-2xl border border-border/75 bg-card shadow-xs shadow-black/5">
                {filteredClients.map((client, idx) => {
                  const tone = avatarToneFor(client.id);
                  const projectCount = client.projects?.length ?? 0;

                  return (
                    <Pressable
                      key={client.id}
                      accessibilityRole="button"
                      accessibilityLabel={`View client ${client.member.name}`}
                      onPress={() => setSelectedClient(client)}
                      className={cn(
                        "flex-row items-center gap-3.5 px-4 py-3.5 active:bg-secondary/45",
                        idx > 0 && "border-t border-border/50",
                      )}
                    >
                      <Avatar
                        alt={client.member.name}
                        className="size-12 shrink-0"
                      >
                        {resolveMediaUrl(client.member.image) ? (
                          <AvatarImage
                            source={{
                              uri: resolveMediaUrl(client.member.image)!,
                            }}
                          />
                        ) : null}
                        <AvatarFallback className={tone.bg}>
                          <Text className={cn("text-sm font-bold", tone.text)}>
                            {initialsFor(client.member.name)}
                          </Text>
                        </AvatarFallback>
                      </Avatar>

                      <View className="min-w-0 flex-1 gap-1">
                        <Text
                          numberOfLines={2}
                          className="text-sm font-bold leading-snug text-foreground"
                        >
                          {client.member.name}
                        </Text>
                        {client.member.email ? (
                          <Text
                            numberOfLines={1}
                            className="text-xs text-muted-foreground"
                          >
                            {client.member.email}
                          </Text>
                        ) : null}
                        <View className="mt-0.5 flex-row flex-wrap items-center gap-1.5">
                          <View
                            className={cn(
                              "overflow-hidden rounded-[999px] px-2.5 py-0.5",
                              client.is_active
                                ? "bg-pastel-success"
                                : "bg-secondary",
                            )}
                          >
                            <Text
                              className={cn(
                                "text-micro font-bold",
                                client.is_active
                                  ? "text-success"
                                  : "text-muted-foreground",
                              )}
                            >
                              {client.role?.name ??
                                (client.is_active ? "Active" : "Inactive")}
                            </Text>
                          </View>

                          {projectCount > 0 ? (
                            <View className="overflow-hidden rounded-[999px] bg-pastel-info px-2.5 py-0.5">
                              <Text className="text-micro font-bold text-primary">
                                {projectCount}{" "}
                                {projectCount === 1 ? "project" : "projects"}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>

                      <View className="size-7 shrink-0 items-center justify-center rounded-full bg-secondary/70">
                        <Icon
                          as={ChevronRight}
                          size={15}
                          className="text-muted-foreground"
                        />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      {/* Member Details Sheet */}
      <Dialog
        open={Boolean(selectedMember)}
        onOpenChange={(open) => {
          if (!open) setSelectedMember(null);
        }}
      >
        <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          {selectedMember ? (
            <>
              <DialogHeader className="border-b border-border/70 pb-3.5 pr-10 text-left">
                <View className="flex-row items-center gap-3">
                  <Avatar
                    alt={selectedMember.member.full_name}
                    className="size-12 shrink-0"
                  >
                    {resolveMediaUrl(selectedMember.member.image) ? (
                      <AvatarImage
                        source={{
                          uri: resolveMediaUrl(selectedMember.member.image)!,
                        }}
                      />
                    ) : null}
                    <AvatarFallback
                      className={avatarToneFor(selectedMember.id).bg}
                    >
                      <Text
                        className={cn(
                          "text-sm font-bold",
                          avatarToneFor(selectedMember.id).text,
                        )}
                      >
                        {initialsFor(selectedMember.member.full_name)}
                      </Text>
                    </AvatarFallback>
                  </Avatar>
                  <View className="min-w-0 flex-1 gap-0.5">
                    <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                      {selectedMember.member.full_name}
                    </DialogTitle>
                    <Text
                      numberOfLines={1}
                      className="text-xs text-muted-foreground"
                    >
                      {selectedWorkspace.name}
                    </Text>
                  </View>
                </View>
              </DialogHeader>

              <View className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/75 bg-card">
                <View className="flex-row items-center justify-between gap-3 px-4 py-3.5">
                  <View className="flex-row items-center gap-2">
                    <Icon
                      as={Mail}
                      size={14}
                      className="text-muted-foreground"
                    />
                    <Text className="text-xs font-medium text-muted-foreground">
                      Email
                    </Text>
                  </View>
                  <Text
                    selectable
                    numberOfLines={1}
                    className="min-w-0 flex-1 text-right text-xs font-semibold text-foreground"
                  >
                    {selectedMember.member.email}
                  </Text>
                </View>

                <View className="flex-row items-center justify-between gap-3 px-4 py-3.5">
                  <View className="flex-row items-center gap-2">
                    <Icon
                      as={ShieldCheck}
                      size={14}
                      className="text-muted-foreground"
                    />
                    <Text className="text-xs font-medium text-muted-foreground">
                      Role
                    </Text>
                  </View>
                  <View
                    className={cn(
                      "flex-row items-center gap-1 overflow-hidden rounded-[999px] px-2.5 py-1",
                      selectedMember.role?.is_ownership
                        ? "bg-pastel-warning"
                        : "bg-pastel-info",
                    )}
                  >
                    {selectedMember.role?.is_ownership ? (
                      <Icon as={Crown} size={11} className="text-warning" />
                    ) : null}
                    <Text
                      className={cn(
                        "text-xs font-bold",
                        selectedMember.role?.is_ownership
                          ? "text-warning"
                          : "text-primary",
                      )}
                    >
                      {selectedMember.role?.name ?? "Member"}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center justify-between gap-3 px-4 py-3.5">
                  <Text className="text-xs font-medium text-muted-foreground">
                    Status
                  </Text>
                  <View
                    className={cn(
                      "flex-row items-center gap-1.5 overflow-hidden rounded-[999px] px-2.5 py-1",
                      selectedMember.is_active
                        ? "bg-pastel-success"
                        : "bg-secondary",
                    )}
                  >
                    <View
                      className={cn(
                        "size-1.5 rounded-full",
                        selectedMember.is_active
                          ? "bg-success"
                          : "bg-muted-foreground",
                      )}
                    />
                    <Text
                      className={cn(
                        "text-xs font-bold",
                        selectedMember.is_active
                          ? "text-success"
                          : "text-muted-foreground",
                      )}
                    >
                      {selectedMember.is_active ? "Active" : "Inactive"}
                    </Text>
                  </View>
                </View>
              </View>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Role Details Sheet (Smooth GestureScrollView + Module-Grouped Permissions) */}
      <Dialog
        open={Boolean(selectedRole)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedRole(null);
            setRolePermSearch("");
          }
        }}
      >
        <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          {selectedRole ? (
            <>
              <DialogHeader className="border-b border-border/70 pb-3.5 pr-10 text-left">
                <View className="flex-row items-center gap-3">
                  <View
                    className={cn(
                      "size-11 shrink-0 items-center justify-center rounded-2xl",
                      selectedRole.is_ownership
                        ? "bg-pastel-warning"
                        : "bg-pastel-info",
                    )}
                  >
                    <Icon
                      as={selectedRole.is_ownership ? Crown : ShieldCheck}
                      size={20}
                      className={
                        selectedRole.is_ownership
                          ? "text-warning"
                          : "text-primary"
                      }
                    />
                  </View>
                  <View className="min-w-0 flex-1 gap-1">
                    <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                      {selectedRole.name}
                    </DialogTitle>
                    <View className="flex-row flex-wrap items-center gap-1.5">
                      <View
                        className={cn(
                          "overflow-hidden rounded-[999px] px-2 py-0.5",
                          selectedRole.is_ownership
                            ? "bg-pastel-warning"
                            : "bg-pastel-info",
                        )}
                      >
                        <Text
                          className={cn(
                            "text-micro font-bold",
                            selectedRole.is_ownership
                              ? "text-warning"
                              : "text-primary",
                          )}
                        >
                          {selectedRole.is_ownership
                            ? "Owner Access"
                            : "Standard Role"}
                        </Text>
                      </View>
                      <View className="overflow-hidden rounded-[999px] bg-secondary px-2 py-0.5">
                        <Text className="text-micro font-semibold text-muted-foreground">
                          {selectedRole.permissions.length}{" "}
                          {selectedRole.permissions.length === 1
                            ? "permission"
                            : "permissions"}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              </DialogHeader>

              {/* Inline Permission Filter when 8+ permissions */}
              {selectedRole.permissions.length >= 8 ? (
                <View className="h-10 flex-row items-center gap-2 rounded-xl border border-border/80 bg-secondary/40 px-3">
                  <Icon
                    as={Search}
                    size={14}
                    className="text-muted-foreground"
                  />
                  <Input
                    accessibilityLabel="Search role permissions"
                    placeholder="Filter permissions..."
                    value={rolePermSearch}
                    onChangeText={setRolePermSearch}
                    className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
                  />
                  {rolePermSearch.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Clear permission filter"
                      onPress={() => setRolePermSearch("")}
                      className="size-5 items-center justify-center rounded-full bg-secondary"
                    >
                      <Icon
                        as={X}
                        size={11}
                        className="text-muted-foreground"
                      />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              <GestureScrollView
                className="min-h-0 shrink"
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerClassName="gap-3 pb-4"
              >
                {selectedRole.description?.trim() ? (
                  <View className="rounded-2xl border border-border/75 bg-secondary/35 px-3.5 py-3">
                    <Text className="text-xs leading-5 text-foreground">
                      {selectedRole.description.trim()}
                    </Text>
                  </View>
                ) : null}

                {(selectedRole.permissions ?? []).length === 0 ? (
                  <View className="items-center justify-center gap-2 rounded-2xl border border-dashed border-border/80 py-8">
                    <Icon
                      as={Lock}
                      size={18}
                      className="text-muted-foreground"
                    />
                    <Text className="text-xs font-medium text-muted-foreground">
                      No specific permissions assigned to this role.
                    </Text>
                  </View>
                ) : groupedRolePermissions.length === 0 ? (
                  <View className="items-center justify-center rounded-2xl border border-dashed border-border/80 py-8">
                    <Text className="text-xs font-medium text-muted-foreground">
                      No permissions match &ldquo;{rolePermSearch}&rdquo;.
                    </Text>
                  </View>
                ) : (
                  groupedRolePermissions.map((section) => (
                    <View
                      key={section.module}
                      className="overflow-hidden rounded-2xl border border-border/75 bg-card"
                    >
                      <View className="flex-row items-center justify-between border-b border-border/60 bg-secondary/45 px-3.5 py-2">
                        <Text className="text-micro font-bold uppercase tracking-wider text-muted-foreground">
                          {section.module}
                        </Text>
                        <View className="overflow-hidden rounded-[999px] bg-background px-2 py-0.5">
                          <Text className="text-micro font-bold text-foreground">
                            {section.items.length}
                          </Text>
                        </View>
                      </View>

                      <View className="divide-y divide-border/50">
                        {section.items.map((perm) => (
                          <View
                            key={perm.key}
                            className="flex-row items-center gap-2.5 px-3.5 py-2.5"
                          >
                            <View className="size-5 shrink-0 items-center justify-center rounded-full bg-pastel-success">
                              <Icon
                                as={Check}
                                size={11}
                                className="text-success"
                              />
                            </View>
                            <Text className="flex-1 text-xs font-medium text-foreground">
                              {perm.label}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ))
                )}
              </GestureScrollView>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Client Details Sheet */}
      <Dialog
        open={Boolean(selectedClient)}
        onOpenChange={(open) => {
          if (!open) setSelectedClient(null);
        }}
      >
        <DialogContent variant="sheet" className="gap-3.5 px-5 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          {selectedClient ? (
            <>
              <DialogHeader className="border-b border-border/70 pb-3.5 pr-10 text-left">
                <View className="flex-row items-center gap-3">
                  <Avatar
                    alt={selectedClient.member.name}
                    className="size-12 shrink-0"
                  >
                    {resolveMediaUrl(selectedClient.member.image) ? (
                      <AvatarImage
                        source={{
                          uri: resolveMediaUrl(selectedClient.member.image)!,
                        }}
                      />
                    ) : null}
                    <AvatarFallback
                      className={avatarToneFor(selectedClient.id).bg}
                    >
                      <Text
                        className={cn(
                          "text-sm font-bold",
                          avatarToneFor(selectedClient.id).text,
                        )}
                      >
                        {initialsFor(selectedClient.member.name)}
                      </Text>
                    </AvatarFallback>
                  </Avatar>
                  <View className="min-w-0 flex-1 gap-0.5">
                    <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                      {selectedClient.member.name}
                    </DialogTitle>
                    <Text className="text-xs text-muted-foreground">
                      Client portal access
                    </Text>
                  </View>
                </View>
              </DialogHeader>

              <View className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/75 bg-card">
                {selectedClient.member.email ? (
                  <View className="flex-row items-center justify-between gap-3 px-4 py-3.5">
                    <View className="flex-row items-center gap-2">
                      <Icon
                        as={Mail}
                        size={14}
                        className="text-muted-foreground"
                      />
                      <Text className="text-xs font-medium text-muted-foreground">
                        Email
                      </Text>
                    </View>
                    <Text
                      selectable
                      numberOfLines={1}
                      className="min-w-0 flex-1 text-right text-xs font-semibold text-foreground"
                    >
                      {selectedClient.member.email}
                    </Text>
                  </View>
                ) : null}
                <View className="flex-row items-center justify-between gap-3 px-4 py-3.5">
                  <Text className="text-xs font-medium text-muted-foreground">
                    Access
                  </Text>
                  <View
                    className={cn(
                      "flex-row items-center gap-1.5 overflow-hidden rounded-[999px] px-2.5 py-1",
                      selectedClient.is_active
                        ? "bg-pastel-success"
                        : "bg-secondary",
                    )}
                  >
                    <View
                      className={cn(
                        "size-1.5 rounded-full",
                        selectedClient.is_active
                          ? "bg-success"
                          : "bg-muted-foreground",
                      )}
                    />
                    <Text
                      className={cn(
                        "text-xs font-bold",
                        selectedClient.is_active
                          ? "text-success"
                          : "text-muted-foreground",
                      )}
                    >
                      {selectedClient.role?.name ??
                        (selectedClient.is_active ? "Active" : "Inactive")}
                    </Text>
                  </View>
                </View>
              </View>

              {selectedClient.projects && selectedClient.projects.length > 0 ? (
                <View className="gap-2">
                  <Text className="text-micro font-bold uppercase tracking-wider text-muted-foreground">
                    Assigned projects ({selectedClient.projects.length})
                  </Text>
                  <View className="flex-row flex-wrap gap-1.5">
                    {selectedClient.projects.map((p) => (
                      <View
                        key={p.id}
                        className="flex-row items-center gap-1.5 overflow-hidden rounded-[999px] bg-pastel-info px-3 py-1.5"
                      >
                        <Icon
                          as={FolderKanban}
                          size={12}
                          className="text-primary"
                        />
                        <Text className="text-xs font-bold text-primary">
                          {p.title}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}
