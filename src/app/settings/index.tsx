import { router } from "expo-router";
import {
  Activity,
  Bell,
  Building2,
  ChevronRight,
  Clock,
  Download,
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
import { FeatureScreen } from "@/components/layout/feature-screen";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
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
      iconBg: "bg-destructive/10",
      iconColor: "text-destructive",
      onPress: () => router.push("/trash"),
    },
  ];

  const roleBadge = roleName?.trim() || (isSuperuser ? "Superuser" : "Member");

  function renderSection(title: string, rows: SettingsRow[]) {
    if (rows.length === 0) return null;
    return (
      <View className="gap-2">
        <Text className="px-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </Text>
        <Card className="overflow-hidden rounded-2xl border-border/80 bg-card py-0 shadow-none">
          {rows.map((row, idx) => (
            <Pressable
              key={row.key}
              accessibilityRole="button"
              onPress={row.onPress}
              className={cn(
                "flex-row items-center gap-3 px-4 py-3 active:bg-secondary/50",
                idx > 0 && "border-t border-border/60",
              )}
            >
              <View
                className={cn(
                  "size-9 items-center justify-center rounded-xl",
                  row.iconBg,
                )}
              >
                <Icon as={row.icon} size={17} className={row.iconColor} />
              </View>
              <View className="min-w-0 flex-1 gap-0.5">
                <Text
                  numberOfLines={1}
                  className="text-sm font-semibold text-foreground"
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
        </Card>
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
        contentContainerClassName="gap-4 px-4 pb-8 pt-5"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={dashboard.isRefetching}
            onRefresh={() => void dashboard.refetch()}
          />
        }
      >
        {/* Workspace Overview Card */}
        <Card className="gap-3 rounded-2xl border-pastel-info-border bg-pastel-info/35 p-4 shadow-none">
          <View className="flex-row items-center gap-3">
            <View className="size-11 items-center justify-center rounded-xl bg-brand-navy">
              <Icon as={Building2} size={20} className="text-white" />
            </View>
            <View className="min-w-0 flex-1 gap-0.5">
              <Text
                numberOfLines={1}
                className="text-base font-bold text-foreground"
              >
                {selectedWorkspace.name || "Workspace"}
              </Text>
              <Text className="text-xs text-muted-foreground">
                {dashboard.data
                  ? `${dashboard.data.total_active_projects} active products · ${dashboard.data.total_active_unit_members} members`
                  : "Active business unit"}
              </Text>
            </View>
            <Badge
              variant="secondary"
              className="rounded-full border-0 bg-card px-2.5 py-1"
            >
              <Text className="text-micro font-semibold text-primary">
                {roleBadge}
              </Text>
            </Badge>
          </View>
        </Card>

        {renderSection("Team & Access", accessRows)}
        {renderSection("Workspace Tools", workspaceToolRows)}

        {/* Notifications & Appearance */}
        <View className="gap-2">
          <Text className="px-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Preferences
          </Text>
          <Card className="overflow-hidden rounded-2xl border-border/80 bg-card py-0 shadow-none">
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/notification-preferences")}
              className="flex-row items-center gap-3 px-4 py-3 active:bg-secondary/50"
            >
              <View className="size-9 items-center justify-center rounded-xl bg-pastel-info">
                <Icon as={Bell} size={17} className="text-primary" />
              </View>
              <View className="min-w-0 flex-1 gap-0.5">
                <Text className="text-sm font-semibold text-foreground">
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
              <Text className="text-xs font-semibold text-muted-foreground">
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
                        className={active ? "text-white" : "text-muted-foreground"}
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
          </Card>
        </View>
      </ScrollView>
    </FeatureScreen>
  );
}
