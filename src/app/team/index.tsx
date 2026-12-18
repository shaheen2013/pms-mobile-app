import { Crown, Search, ShieldCheck, UserCheck, Users } from "lucide-react-native";
import { useMemo, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import {
  useUnitClients,
  useUnitMemberships,
  useUnitRoles,
} from "@/lib/api/hooks/use-members-roles";
import { useUnitPermissions } from "@/lib/api/hooks/use-permissions";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

type TeamTab = "members" | "roles" | "clients";

function initialsFor(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export default function TeamScreen() {
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const [tab, setTab] = useState<TeamTab>("members");
  const [search, setSearch] = useState("");
  const { can, isReady } = useUnitPermissions(unitId);

  const canMembers =
    !isReady || can("business_unit.view_businessunitmembership");
  const canRoles = !isReady || can("business_unit.view_businessunitrole");
  const canClients =
    !isReady ||
    can("business_unit.view_clientuser") ||
    can("business_unit.view_onboardclientuser");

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
      (memberships.data ?? []).filter((m) =>
        !query ||
        `${m.member.full_name} ${m.member.email} ${m.role?.name ?? ""}`
          .toLowerCase()
          .includes(query),
      ),
    [memberships.data, query],
  );

  const filteredRoles = useMemo(
    () =>
      (roles.data ?? []).filter((r) =>
        !query ||
        `${r.name} ${r.description}`.toLowerCase().includes(query),
      ),
    [roles.data, query],
  );

  const filteredClients = useMemo(
    () =>
      (clients.data ?? []).filter((c) =>
        !query ||
        `${c.member.name} ${c.member.email ?? ""} ${c.role?.name ?? ""}`
          .toLowerCase()
          .includes(query),
      ),
    [clients.data, query],
  );

  return (
    <FeatureScreen
      title="Team & Access"
      subtitle="Members, roles & client access"
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-4 pb-8 pt-5"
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

      <Tabs value={tab} onValueChange={(v) => setTab(v as TeamTab)}>
        <TabsList className="h-12 w-full">
          {canMembers ? (
            <TabsTrigger value="members" className="flex-1">
              <Text>Members</Text>
            </TabsTrigger>
          ) : null}
          {canRoles ? (
            <TabsTrigger value="roles" className="flex-1">
              <Text>Roles</Text>
            </TabsTrigger>
          ) : null}
          {canClients ? (
            <TabsTrigger value="clients" className="flex-1">
              <Text>Clients</Text>
            </TabsTrigger>
          ) : null}
        </TabsList>

        <View className="mt-3 flex-row items-center rounded-2xl border border-border/80 bg-card px-3">
          <Icon as={Search} size={16} className="text-muted-foreground" />
          <Input
            accessibilityLabel="Search team directory"
            placeholder={`Search ${tab}...`}
            value={search}
            onChangeText={setSearch}
            className="h-12 flex-1 border-0 bg-transparent px-2 shadow-none"
          />
        </View>

        <TabsContent value="members" className="mt-3 gap-3">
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
          {filteredMembers.map((item) => (
            <Card key={item.id} className="gap-2.5 rounded-2xl p-3.5 shadow-none">
              <View className="flex-row items-center gap-3">
                <Avatar alt={item.member.full_name} className="size-11">
                  {item.member.image ? (
                    <AvatarImage source={{ uri: item.member.image }} />
                  ) : null}
                  <AvatarFallback className="bg-pastel-info">
                    <Text className="text-xs font-bold text-primary">
                      {initialsFor(item.member.full_name)}
                    </Text>
                  </AvatarFallback>
                </Avatar>
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text
                    numberOfLines={1}
                    className="text-sm font-semibold text-foreground"
                  >
                    {item.member.full_name}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-xs text-muted-foreground"
                  >
                    {item.member.email}
                  </Text>
                </View>
                <Badge
                  variant="outline"
                  className={cn(
                    item.is_active
                      ? "border-success/30 bg-pastel-success"
                      : "border-border bg-secondary",
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      item.is_active
                        ? "text-success"
                        : "text-muted-foreground",
                    )}
                  >
                    {item.role?.name ?? (item.is_active ? "Active" : "Inactive")}
                  </Text>
                </Badge>
              </View>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="roles" className="mt-3 gap-3">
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
          {filteredRoles.map((role) => (
            <Card key={role.id} className="gap-2 rounded-2xl p-4 shadow-none">
              <View className="flex-row items-center justify-between gap-2">
                <View className="flex-row items-center gap-2">
                  <View className="size-8 items-center justify-center rounded-xl bg-pastel-info">
                    <Icon
                      as={role.is_ownership ? Crown : ShieldCheck}
                      size={15}
                      className={
                        role.is_ownership ? "text-warning" : "text-primary"
                      }
                    />
                  </View>
                  <Text className="text-base font-semibold text-foreground">
                    {role.name}
                  </Text>
                </View>
                <Badge variant="secondary" className="border-0 bg-secondary">
                  <Text className="text-xs font-semibold text-muted-foreground">
                    {role.permissions.length} perms
                  </Text>
                </Badge>
              </View>
              {role.description ? (
                <Text className="text-xs leading-5 text-muted-foreground">
                  {role.description}
                </Text>
              ) : null}
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="clients" className="mt-3 gap-3">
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
          {filteredClients.map((client) => (
            <Card key={client.id} className="gap-2 rounded-2xl p-4 shadow-none">
              <View className="flex-row items-center gap-3">
                <Avatar alt={client.member.name} className="size-10">
                  {client.member.image ? (
                    <AvatarImage source={{ uri: client.member.image }} />
                  ) : null}
                  <AvatarFallback className="bg-pastel-planning">
                    <Text className="text-xs font-bold text-planning">
                      {initialsFor(client.member.name)}
                    </Text>
                  </AvatarFallback>
                </Avatar>
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text
                    numberOfLines={1}
                    className="text-sm font-semibold text-foreground"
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
                </View>
                <Badge
                  variant="outline"
                  className={cn(
                    client.is_active
                      ? "border-success/30 bg-pastel-success"
                      : "border-border bg-secondary",
                  )}
                >
                  <Text
                    className={cn(
                      "text-xs font-semibold",
                      client.is_active
                        ? "text-success"
                        : "text-muted-foreground",
                    )}
                  >
                    {client.role?.name ?? (client.is_active ? "Active" : "Inactive")}
                  </Text>
                </Badge>
              </View>
              {client.projects && client.projects.length > 0 ? (
                <View className="flex-row flex-wrap gap-1.5 pt-1">
                  {client.projects.slice(0, 4).map((p) => (
                    <Badge
                      key={p.id}
                      variant="secondary"
                      className="border-0 bg-secondary"
                    >
                      <Text className="text-xs text-muted-foreground">
                        {p.title}
                      </Text>
                    </Badge>
                  ))}
                </View>
              ) : null}
            </Card>
          ))}
        </TabsContent>
      </Tabs>
      </ScrollView>
    </FeatureScreen>
  );
}
