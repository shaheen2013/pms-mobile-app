import { useLocalSearchParams } from "expo-router";
import {
  ChevronRight,
  Crown,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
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
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function resolveTeamTab(raw?: string): TeamTab {
  if (raw === "members" || raw === "roles" || raw === "clients") {
    return raw;
  }
  return "members";
}

export default function TeamScreen() {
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

  const memberships = useUnitMemberships(
    unitId,
    tab === "members" && canMembers,
  );
  const roles = useUnitRoles(unitId, tab === "roles" && canRoles);
  const clients = useUnitClients(
    unitId,
    "client_user",
    tab === "clients" && canClients,
  );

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

  const tabs: { key: TeamTab; label: string; count?: number; visible: boolean }[] = [
    {
      key: "members",
      label: "Members",
      count: memberships.data ? filteredMembers.length : undefined,
      visible: canMembers,
    },
    {
      key: "roles",
      label: "Roles",
      count: roles.data ? filteredRoles.length : undefined,
      visible: canRoles,
    },
    {
      key: "clients",
      label: "Clients",
      count: clients.data ? filteredClients.length : undefined,
      visible: canClients,
    },
  ];

  const activeCount =
    tab === "members"
      ? filteredMembers.length
      : tab === "roles"
        ? filteredRoles.length
        : filteredClients.length;

  return (
    <FeatureScreen
      title="Team & Access"
      subtitle="Members, roles & client access"
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-3.5 px-4 pb-8 pt-5"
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
        {/* Segmented 3-Way Tab Bar */}
        <View className="flex-row rounded-2xl border border-border/80 bg-card p-1">
          {tabs
            .filter((t) => t.visible)
            .map((t) => {
              const active = tab === t.key;
              return (
                <Pressable
                  key={t.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setTab(t.key)}
                  className={cn(
                    "flex-1 flex-row items-center justify-center gap-1.5 rounded-xl py-2.5",
                    active && "bg-brand-navy",
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      active ? "text-white" : "text-muted-foreground",
                    )}
                  >
                    {t.label}
                  </Text>
                  {active && t.count !== undefined ? (
                    <Text className="text-xs font-semibold text-white/80">
                      {t.count}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
        </View>

        {/* Search Input */}
        <View className="flex-row items-center rounded-xl border border-border/80 bg-card px-3">
          <Icon as={Search} size={16} className="text-muted-foreground" />
          <Input
            accessibilityLabel="Search team directory"
            placeholder={`Search ${tab}`}
            value={search}
            onChangeText={setSearch}
            className="h-11 flex-1 border-0 bg-transparent px-2 text-sm shadow-none"
          />
          {search.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearch("")}
              className="size-6 items-center justify-center rounded-full bg-secondary"
            >
              <Icon as={X} size={12} className="text-muted-foreground" />
            </Pressable>
          ) : null}
        </View>

        {/* Workspace Count Label */}
        <Text className="px-0.5 text-xs font-medium text-muted-foreground">
          {selectedWorkspace.name} · {activeCount}
        </Text>

        {/* Members Tab */}
        {tab === "members" ? (
          <View className="gap-3">
            <ApiFeedback
              error={memberships.error}
              loading={memberships.isLoading}
              skeletonVariant="cards"
            />
            {!memberships.isLoading && filteredMembers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No members found"
                description="Try adjusting your search query."
              />
            ) : null}
            {filteredMembers.length > 0 ? (
              <Card className="overflow-hidden rounded-2xl border-border/80 bg-card py-0 shadow-none">
                {filteredMembers.map((item, idx) => {
                  const tone = avatarToneFor(item.id);
                  const isYou =
                    Boolean(me.data?.email) &&
                    Boolean(item.member.email) &&
                    item.member.email.toLowerCase() ===
                      me.data?.email?.toLowerCase();
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityLabel={`View member ${item.member.full_name}`}
                      onPress={() => setSelectedMember(item)}
                      className={cn(
                        "flex-row items-center gap-3 px-4 py-3 active:bg-secondary/50",
                        idx > 0 && "border-t border-border/60",
                      )}
                    >
                      <Avatar alt={item.member.full_name} className="size-10">
                        {item.member.image ? (
                          <AvatarImage source={{ uri: item.member.image }} />
                        ) : null}
                        <AvatarFallback className={tone.bg}>
                          <Text className={cn("text-xs font-bold", tone.text)}>
                            {initialsFor(item.member.full_name)}
                          </Text>
                        </AvatarFallback>
                      </Avatar>
                      <View className="min-w-0 flex-1 gap-0.5">
                        <Text
                          numberOfLines={1}
                          className="text-subhead font-semibold text-foreground"
                        >
                          {item.member.full_name}
                          {isYou ? " · You" : ""}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="text-xs text-muted-foreground"
                        >
                          {item.member.email}
                        </Text>
                      </View>
                      <Icon
                        as={ChevronRight}
                        size={16}
                        className="text-muted-foreground"
                      />
                    </Pressable>
                  );
                })}
              </Card>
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
            />
            {!roles.isLoading && filteredRoles.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="No roles found"
                description="No roles matched your filter."
              />
            ) : null}
            {filteredRoles.length > 0 ? (
              <Card className="overflow-hidden rounded-2xl border-border/80 bg-card py-0 shadow-none">
                {filteredRoles.map((role, idx) => (
                  <Pressable
                    key={role.id}
                    accessibilityRole="button"
                    accessibilityLabel={`View role ${role.name}`}
                    onPress={() => setSelectedRole(role)}
                    className={cn(
                      "flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50",
                      idx > 0 && "border-t border-border/60",
                    )}
                  >
                    <View
                      className={cn(
                        "size-10 items-center justify-center rounded-full",
                        role.is_ownership ? "bg-pastel-warning" : "bg-pastel-info",
                      )}
                    >
                      <Icon
                        as={role.is_ownership ? Crown : ShieldCheck}
                        size={17}
                        className={
                          role.is_ownership ? "text-warning" : "text-primary"
                        }
                      />
                    </View>
                    <View className="min-w-0 flex-1 gap-0.5">
                      <Text
                        numberOfLines={1}
                        className="text-subhead font-semibold text-foreground"
                      >
                        {role.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        className="text-xs text-muted-foreground"
                      >
                        {role.description ||
                          `${role.permissions.length} permissions`}
                      </Text>
                    </View>
                    <Text className="text-xs font-medium text-muted-foreground">
                      {role.permissions.length}
                    </Text>
                    <Icon
                      as={ChevronRight}
                      size={16}
                      className="text-muted-foreground"
                    />
                  </Pressable>
                ))}
              </Card>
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
            />
            {!clients.isLoading && filteredClients.length === 0 ? (
              <EmptyState
                icon={UserCheck}
                title="No clients found"
                description="No client memberships matched your filter."
              />
            ) : null}
            {filteredClients.length > 0 ? (
              <Card className="overflow-hidden rounded-2xl border-border/80 bg-card py-0 shadow-none">
                {filteredClients.map((client, idx) => {
                  const tone = avatarToneFor(client.id);
                  return (
                    <Pressable
                      key={client.id}
                      accessibilityRole="button"
                      accessibilityLabel={`View client ${client.member.name}`}
                      onPress={() => setSelectedClient(client)}
                      className={cn(
                        "flex-row items-center gap-3 px-4 py-3 active:bg-secondary/50",
                        idx > 0 && "border-t border-border/60",
                      )}
                    >
                      <Avatar alt={client.member.name} className="size-10">
                        {client.member.image ? (
                          <AvatarImage source={{ uri: client.member.image }} />
                        ) : null}
                        <AvatarFallback className={tone.bg}>
                          <Text className={cn("text-xs font-bold", tone.text)}>
                            {initialsFor(client.member.name)}
                          </Text>
                        </AvatarFallback>
                      </Avatar>
                      <View className="min-w-0 flex-1 gap-0.5">
                        <Text
                          numberOfLines={1}
                          className="text-subhead font-semibold text-foreground"
                        >
                          {client.member.name}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="text-xs text-muted-foreground"
                        >
                          {client.member.email ??
                            client.role?.name ??
                            (client.is_active ? "Active" : "Inactive")}
                        </Text>
                      </View>
                      <Icon
                        as={ChevronRight}
                        size={16}
                        className="text-muted-foreground"
                      />
                    </Pressable>
                  );
                })}
              </Card>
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
        <DialogContent variant="sheet" className="gap-4 px-5 pb-6 pt-4">
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-bold">
              {selectedMember?.member.full_name ?? "Member"}
            </DialogTitle>
          </DialogHeader>
          {selectedMember ? (
            <View className="gap-2 rounded-2xl border border-border/70 bg-secondary/40 p-3.5">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-xs font-medium text-muted-foreground">
                  Email
                </Text>
                <Text className="text-xs font-semibold text-foreground">
                  {selectedMember.member.email}
                </Text>
              </View>
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-xs font-medium text-muted-foreground">
                  Role
                </Text>
                <Badge variant="secondary" className="border-0 bg-pastel-info px-2 py-0.5">
                  <Text className="text-xs font-semibold text-primary">
                    {selectedMember.role?.name ?? "Member"}
                  </Text>
                </Badge>
              </View>
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-xs font-medium text-muted-foreground">
                  Status
                </Text>
                <Badge
                  variant="secondary"
                  className={cn(
                    "border-0 px-2 py-0.5",
                    selectedMember.is_active
                      ? "bg-pastel-success"
                      : "bg-secondary",
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      selectedMember.is_active
                        ? "text-success"
                        : "text-muted-foreground",
                    )}
                  >
                    {selectedMember.is_active ? "Active" : "Inactive"}
                  </Text>
                </Badge>
              </View>
            </View>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Role Details Sheet */}
      <Dialog
        open={Boolean(selectedRole)}
        onOpenChange={(open) => {
          if (!open) setSelectedRole(null);
        }}
      >
        <DialogContent variant="sheet" className="gap-4 px-5 pb-6 pt-4">
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-bold">
              {selectedRole?.name ?? "Role"}
            </DialogTitle>
          </DialogHeader>
          {selectedRole ? (
            <View className="gap-3">
              {selectedRole.description ? (
                <Text className="text-xs leading-5 text-muted-foreground">
                  {selectedRole.description}
                </Text>
              ) : null}
              <View className="flex-row items-center justify-between rounded-2xl border border-border/70 bg-secondary/40 px-3.5 py-3">
                <Text className="text-xs font-medium text-muted-foreground">
                  Permissions
                </Text>
                <Text className="text-xs font-bold text-foreground">
                  {selectedRole.permissions.length}
                </Text>
              </View>
            </View>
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
        <DialogContent variant="sheet" className="gap-4 px-5 pb-6 pt-4">
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-bold">
              {selectedClient?.member.name ?? "Client"}
            </DialogTitle>
          </DialogHeader>
          {selectedClient ? (
            <View className="gap-3">
              <View className="gap-2 rounded-2xl border border-border/70 bg-secondary/40 p-3.5">
                {selectedClient.member.email ? (
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="text-xs font-medium text-muted-foreground">
                      Email
                    </Text>
                    <Text className="text-xs font-semibold text-foreground">
                      {selectedClient.member.email}
                    </Text>
                  </View>
                ) : null}
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="text-xs font-medium text-muted-foreground">
                    Role
                  </Text>
                  <Text className="text-xs font-semibold text-foreground">
                    {selectedClient.role?.name ??
                      (selectedClient.is_active ? "Active" : "Inactive")}
                  </Text>
                </View>
              </View>
              {selectedClient.projects && selectedClient.projects.length > 0 ? (
                <View className="gap-2">
                  <Text className="text-xs font-medium text-muted-foreground">
                    Projects
                  </Text>
                  <View className="flex-row flex-wrap gap-1.5">
                    {selectedClient.projects.map((p) => (
                      <Badge
                        key={p.id}
                        variant="secondary"
                        className="border-0 bg-pastel-info px-2.5 py-1"
                      >
                        <Text className="text-xs font-semibold text-primary">
                          {p.title}
                        </Text>
                      </Badge>
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}
        </DialogContent>
      </Dialog>
    </FeatureScreen>
  );
}
