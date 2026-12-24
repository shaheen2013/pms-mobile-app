import { router } from "expo-router";
import {
  Activity,
  Bell,
  Building2,
  ChevronRight,
  Clock,
  Download,
  FolderKanban,
  KeyRound,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useBusinessUnitDashboard } from "@/lib/api/hooks/use-business-units";
import { useUnitPermissions } from "@/lib/api/hooks/use-permissions";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";
import { useThemeStore, type ThemePreference } from "@/store/use-theme-store";

interface SettingsRow {
  key: string;
  label: string;
  subtitle?: string;
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
  onPress: () => void;
}

const THEME_OPTIONS: {
  key: ThemePreference;
  label: string;
  icon: LucideIcon;
}[] = [
  { key: "system", label: "System", icon: Monitor },
  { key: "light", label: "Light", icon: Sun },
  { key: "dark", label: "Dark", icon: Moon },
];

export default function WorkspaceSettingsScreen() {
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : 0;
  const insets = useSafeAreaInsets();

  const dashboard = useBusinessUnitDashboard(unitId || undefined);
  const { can, isReady, roleName, isSuperuser } = useUnitPermissions(unitId);
  const themePreference = useThemeStore((s) => s.themePreference);
  const setThemePreference = useThemeStore((s) => s.setThemePreference);

  const canMembers =
    !isReady || can("business_unit.view_businessunitmembership");
  const canRoles = !isReady || can("business_unit.view_businessunitrole");
  const canClients =
    !isReady ||
    can("pms.view_clientuser") ||
    can("pms.view_onboardclientuser");
  const canVault = !isReady || can("pms.view_productcredential");
  const canActivity = !isReady || can("pms.view_notification");

  const accessRows: SettingsRow[] = [
    ...(canMembers
      ? [
          {
            key: "members",
            label: "Members",
            subtitle: "Manage business unit members",
            icon: Users,
            iconBg: "bg-pastel-info",
            iconColor: "text-primary",
            onPress: () =>
              router.push({ pathname: "/team", params: { tab: "members" } }),
          },
        ]
      : []),
    ...(canRoles
      ? [
          {
            key: "roles",
            label: "Roles & Permissions",
            subtitle: "Review unit roles and access rules",
            icon: ShieldCheck,
            iconBg: "bg-pastel-planning",
            iconColor: "text-planning",
            onPress: () =>
              router.push({ pathname: "/team", params: { tab: "roles" } }),
          },
        ]
      : []),
    ...(canClients
      ? [
          {
            key: "clients",
            label: "Client Access",
            subtitle: "External client memberships",
            icon: UserCheck,
            iconBg: "bg-pastel-success",
            iconColor: "text-success",
            onPress: () =>
              router.push({ pathname: "/team", params: { tab: "clients" } }),
          },
        ]
      : []),
  ];

  const workspaceToolRows: SettingsRow[] = [
    {
      key: "hours",
      label: "Hours & Billing",
      subtitle: "Review queues, approvals & invoicing",
      icon: Clock,
      iconBg: "bg-pastel-info",
      iconColor: "text-primary",
      onPress: () => router.push("/hours"),
    },
    ...(canVault
      ? [
          {
            key: "vault",
            label: "Credential Vault",
            subtitle: "Shared secrets & access codes",
            icon: KeyRound,
            iconBg: "bg-pastel-warning",
            iconColor: "text-warning",
            onPress: () => router.push("/vault"),
          },
        ]
      : []),
    {
      key: "export-center",
      label: "Export Center",
      subtitle: "Download workbooks & past runs",
      icon: Download,
      iconBg: "bg-secondary",
      iconColor: "text-foreground",
      onPress: () => router.push("/export-center"),
    },
    ...(canActivity
      ? [
          {
            key: "activity",
            label: "Activity Logs",
            subtitle: "Workspace audit history",
            icon: Activity,
            iconBg: "bg-pastel-success",
            iconColor: "text-success",
            onPress: () => router.push("/activity"),
          },
        ]
      : []),
    {
      key: "trash",
      label: "Trash & Restore",
      subtitle: "Recover deleted tasks within 30 days",
      icon: Trash2,
      iconBg: "bg-destructive/12",
      iconColor: "text-destructive",
      onPress: () => router.push("/trash"),
    },
  ];

  const roleBadge = roleName?.trim() || (isSuperuser ? "Superuser" : "Member");
  const activeProductCount = dashboard.data?.total_active_projects;
  const memberCount = dashboard.data?.total_active_unit_members;

  function renderSection(title: string, rows: SettingsRow[]) {
    if (rows.length === 0) return null;
    return (
      <View className="gap-2">
        <Text className="px-0.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {title}
        </Text>
        <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
          {rows.map((row, idx) => (
            <Pressable
              key={row.key}
              accessibilityRole="button"
              onPress={row.onPress}
              className={cn(
                "flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50",
                idx > 0 && "border-t border-border/60",
              )}
            >
              <View
                className={cn(
                  "size-9 shrink-0 items-center justify-center rounded-xl",
                  row.iconBg,
                )}
              >
                <Icon as={row.icon} size={17} className={row.iconColor} />
              </View>
              <View className="min-w-0 flex-1 gap-0.5">
                <Text
                  numberOfLines={1}
                  className="text-sm font-bold text-foreground"
                >
                  {row.label}
                </Text>
                {row.subtitle ? (
                  <Text
                    numberOfLines={1}
                    className="text-xs text-muted-foreground"
                  >
                    {row.subtitle}
                  </Text>
                ) : null}
              </View>
              <Icon
                as={ChevronRight}
                size={16}
                className="text-muted-foreground"
              />
            </Pressable>
          ))}
        </View>
      </View>
    );
  }

  return (
    <FeatureScreen
      title="Workspace Settings"
      subtitle={selectedWorkspace.name || "Workspace preferences & access"}
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-4 px-4 pt-4"
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 16) + 28,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={dashboard.isRefetching}
            onRefresh={() => void dashboard.refetch()}
          />
        }
      >
        {/* 2-Band Light-Themed Workspace Overview Card */}
        <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
          <View className="flex-row items-center justify-between gap-3 px-4 pb-3.5 pt-3.5">
            <View className="min-w-0 flex-1 flex-row items-center gap-3">
              <View className="size-10 shrink-0 items-center justify-center rounded-xl bg-pastel-info">
                <Icon as={Building2} size={19} className="text-primary" />
              </View>
              <View className="min-w-0 flex-1 gap-0.5">
                <Text
                  numberOfLines={1}
                  className="text-base font-extrabold text-foreground"
                >
                  {selectedWorkspace.name || "Workspace"}
                </Text>
                <Text
                  numberOfLines={1}
                  className="text-xs text-muted-foreground"
                >
                  Active business unit
                </Text>
              </View>
            </View>

            <View className="shrink-0 overflow-hidden rounded-[999px] bg-pastel-info px-2.5 py-1">
              <Text className="bg-transparent text-micro font-bold text-primary">
                {roleBadge}
              </Text>
            </View>
          </View>

          {dashboard.data ? (
            <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2">
              <View className="flex-row items-center gap-1.5">
                <Icon
                  as={FolderKanban}
                  size={11}
                  className="text-muted-foreground"
                />
                <Text className="text-micro font-medium text-muted-foreground">
                  {activeProductCount}{" "}
                  {activeProductCount === 1
                    ? "active project"
                    : "active projects"}
                </Text>
              </View>

              <View className="flex-row items-center gap-1.5">
                <Icon as={Users} size={11} className="text-muted-foreground" />
                <Text className="text-micro font-semibold text-foreground">
                  {memberCount} {memberCount === 1 ? "member" : "members"}
                </Text>
              </View>
            </View>
          ) : null}
        </View>

        {renderSection("Team & Access", accessRows)}
        {renderSection("Workspace Tools", workspaceToolRows)}

        {/* Notifications & Appearance */}
        <View className="gap-2">
          <Text className="px-0.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Preferences
          </Text>
          <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/notification-preferences")}
              className="flex-row items-center gap-3 px-4 py-3.5 active:bg-secondary/50"
            >
              <View className="size-9 shrink-0 items-center justify-center rounded-xl bg-pastel-info">
                <Icon as={Bell} size={17} className="text-primary" />
              </View>
              <View className="min-w-0 flex-1 gap-0.5">
                <Text className="text-sm font-bold text-foreground">
                  Notification Preferences
                </Text>
                <Text className="text-xs text-muted-foreground">
                  Choose delivery channels and event updates
                </Text>
              </View>
              <Icon
                as={ChevronRight}
                size={16}
                className="text-muted-foreground"
              />
            </Pressable>

            <View className="gap-2.5 border-t border-border/60 px-4 py-3.5">
              <Text className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Appearance
              </Text>
              <View className="flex-row rounded-xl border border-border/70 bg-secondary/70 p-1">
                {THEME_OPTIONS.map((opt) => {
                  const active = themePreference === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: active }}
                      onPress={() => setThemePreference(opt.key)}
                      className={cn(
                        "flex-1 flex-row items-center justify-center gap-1.5 rounded-lg py-2",
                        active && "bg-brand-navy",
                      )}
                    >
                      <Icon
                        as={opt.icon}
                        size={13}
                        className={
                          active ? "text-white" : "text-muted-foreground"
                        }
                      />
                      <Text
                        className={cn(
                          "text-xs font-semibold",
                          active ? "text-white" : "text-muted-foreground",
                        )}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </FeatureScreen>
  );
}
