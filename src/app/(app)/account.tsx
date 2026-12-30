import Constants from "expo-constants";
import { router } from "expo-router";
import {
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  History,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  Settings,
  ShieldCheck,
  Smile,
  Star,
  Trash2,
  Users,
  Video,
  type LucideIcon,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { Page } from "@/components/layout/page";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import { useUnitPermissions } from "@/lib/api/hooks/use-permissions";
import { useFavorites } from "@/lib/api/hooks/use-search-favorites";
import { resolveUserProfile } from "@/lib/user-profile";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";
import {
  useThemeStore,
  type ThemePreference,
} from "@/store/use-theme-store";

type MenuRow = {
  key: string;
  label: string;
  subtitle?: string;
  meta?: string;
  icon: LucideIcon;
  iconBg?: string;
  iconColor?: string;
  onPress: () => void;
};

function workspaceInitials(name: string, fallback?: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (fallback || "WS").slice(0, 2).toUpperCase();
}

function SectionGroup({
  title,
  rows,
}: {
  title: string;
  rows: MenuRow[];
}) {
  if (rows.length === 0) return null;
  return (
    <View className="gap-1.5">
      <Text className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </Text>
      <Card className="gap-0 overflow-hidden rounded-2xl border border-border/75 bg-card py-0 shadow-none">
        {rows.map((row, index) => (
          <Pressable
            key={row.key}
            accessibilityRole="button"
            accessibilityLabel={row.label}
            onPress={row.onPress}
            className={cn(
              "flex-row items-center gap-3 px-4 py-3 active:bg-secondary/50",
              index > 0 && "border-t border-border/60",
            )}
          >
            <View
              className={cn(
                "size-9 items-center justify-center rounded-xl",
                row.iconBg ?? "bg-secondary/75",
              )}
            >
              <Icon
                as={row.icon}
                size={17}
                className={row.iconColor ?? "text-foreground"}
              />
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
            {row.meta ? (
              <Badge
                variant="secondary"
                className="rounded-full border-0 bg-secondary px-2 py-0.5"
              >
                <Text className="text-micro font-semibold text-muted-foreground">
                  {row.meta}
                </Text>
              </Badge>
            ) : null}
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

const APPEARANCE_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "Auto" },
];

export default function AccountScreen() {
  const storedUser = useAuthStore((s) => s.user);
  const email = useAuthStore((s) => s.email);
  const access = useAuthStore((s) => s.access);
  const workspaces = useAuthStore((s) => s.workspaces);
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const fetchWorkspaces = useAuthStore((s) => s.fetchWorkspaces);
  const selectWorkspace = useAuthStore((s) => s.selectWorkspace);
  const signOut = useAuthStore((s) => s.signOut);

  const themePreference = useThemeStore((s) => s.themePreference);
  const setThemePreference = useThemeStore((s) => s.setThemePreference);

  const [workspaceSheetOpen, setWorkspaceSheetOpen] = useState(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [securitySheetOpen, setSecuritySheetOpen] = useState(false);
  const [helpSheetOpen, setHelpSheetOpen] = useState(false);

  const { data: liveProfile } = useCurrentEmployee();
  const unitId = Number(selectedWorkspace.id);
  const { can, isReady, roleName, isSuperuser } = useUnitPermissions(unitId);
  const favoritesQuery = useFavorites("");

  const { displayName, displayEmail, initials, roleLabel, avatarUri } =
    resolveUserProfile(liveProfile ?? storedUser, access, email);
  const dynamicRoleLabel =
    roleName?.trim() || (isSuperuser ? "Superuser" : "") || roleLabel;

  const favoritesCount =
    favoritesQuery.data?.pages[0]?.count ??
    favoritesQuery.data?.pages.flatMap((page) => page.results).length ??
    0;

  useEffect(() => {
    if (workspaceSheetOpen) {
      void fetchWorkspaces();
    }
  }, [workspaceSheetOpen, fetchWorkspaces]);

  const appVersion = Constants.expoConfig?.version ?? "2.3.0";

  const personalRows: MenuRow[] = [
    {
      key: "favorites",
      label: "Favorites",
      subtitle: "Your starred products, boards & channels",
      meta: favoritesCount > 0 ? String(favoritesCount) : undefined,
      icon: Star,
      iconBg: "bg-pastel-warning",
      iconColor: "text-warning",
      onPress: () => router.push("/favorites"),
    },
  ];

  const workspaceRows: MenuRow[] = [
    {
      key: "hours",
      label: "Hours & Billing",
      subtitle: "Logged time, approvals & invoicing",
      icon: Clock,
      iconBg: "bg-pastel-info",
      iconColor: "text-primary",
      onPress: () => router.push("/hours"),
    },
    ...(isReady &&
    (can("business_unit.view_businessunitmembership") ||
      can("business_unit.view_businessunitrole") ||
      can("pms.view_clientuser") ||
      can("pms.view_onboardclientuser"))
      ? [
          {
            key: "team",
            label: "Team & Access",
            subtitle: "Members, roles & client access",
            icon: Users,
            iconBg: "bg-pastel-planning",
            iconColor: "text-planning",
            onPress: () => router.push("/team"),
          },
        ]
      : []),
    ...(!isReady || can("pms.view_meeting")
      ? [
          {
            key: "meetings",
            label: "Meetings",
            subtitle: "Notes & AI summaries across products",
            icon: Video,
            iconBg: "bg-pastel-info",
            iconColor: "text-primary",
            onPress: () => router.push("/meetings"),
          },
        ]
      : []),
    {
      key: "playbooks",
      label: "Guidance & Playbooks",
      subtitle: "Team SOPs, standards & onboarding",
      icon: BookOpen,
      iconBg: "bg-pastel-info",
      iconColor: "text-primary",
      onPress: () => router.push("/playbooks"),
    },
    ...(!isReady || can("pms.view_productcredential")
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
  ];

  const historyRows: MenuRow[] = [
    ...(isReady && can("pms.view_notification")
      ? [
          {
            key: "activity",
            label: "Activity Logs",
            subtitle: "Workspace audit history",
            icon: History,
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

  const supportRows: MenuRow[] = [
    {
      key: "help",
      label: "Help & feedback",
      subtitle: `App version ${appVersion}`,
      icon: MessageSquare,
      iconBg: "bg-secondary/75",
      iconColor: "text-foreground",
      onPress: () => setHelpSheetOpen(true),
    },
  ];

  const workspaceList =
    workspaces.length > 0 ? workspaces : [selectedWorkspace];

  return (
    <Page nativeID="tab-panel-account" className="gap-3.5 px-4 pb-8 pt-4">
      {/* Profile Identity Card */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Profile details"
        onPress={() => setProfileSheetOpen(true)}
        className="rounded-2xl border border-border/70 bg-card p-4 active:bg-secondary/35"
      >
        <View className="flex-row items-center gap-3.5">
          <View className="relative">
            <Avatar alt={displayName} className="size-16">
              {avatarUri ? <AvatarImage source={{ uri: avatarUri }} /> : null}
              <AvatarFallback className="bg-pastel-info">
                <Text className="text-xl font-bold text-primary">
                  {initials}
                </Text>
              </AvatarFallback>
            </Avatar>
            {/* <View className="absolute bottom-0 right-0 size-6 items-center justify-center rounded-full border-2 border-card bg-brand-navy">
              <Icon as={Pencil} size={11} className="text-white" />
            </View> */}
          </View>

          <View className="min-w-0 flex-1 gap-0.5">
            <Text
              numberOfLines={1}
              className="text-base font-bold text-foreground"
            >
              {displayName}
            </Text>
            <Text
              numberOfLines={1}
              className="text-xs text-muted-foreground"
            >
              {displayEmail || "Signed in with a client access code"}
            </Text>
            <Badge
              variant="secondary"
              className="mt-1 self-start rounded-full border-0 bg-pastel-info px-2.5 py-0.5"
            >
              <Text className="text-micro font-semibold text-primary">
                {dynamicRoleLabel}
              </Text>
            </Badge>
          </View>

          <Icon
            as={ChevronRight}
            size={16}
            className="text-muted-foreground"
          />
        </View>
      </Pressable>

      {/* Workspace Card */}
      <Card className="flex-row items-center gap-3 rounded-2xl border border-border/75 bg-card px-4 py-3 shadow-none">
        <View className="size-9 items-center justify-center rounded-xl bg-pastel-info">
          <Icon as={Layers} size={17} className="text-primary" />
        </View>
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="text-xs font-medium text-muted-foreground">
            Active workspace
          </Text>
          <Text
            numberOfLines={1}
            className="text-sm font-bold text-foreground"
          >
            {selectedWorkspace.name}
          </Text>
        </View>
        <View className="flex-row items-center gap-1.5">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Workspace settings"
            onPress={() => router.push("/settings")}
            className="size-8 items-center justify-center rounded-full bg-secondary active:bg-secondary/70"
          >
            <Icon as={Settings} size={15} className="text-foreground" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Switch workspace"
            onPress={() => setWorkspaceSheetOpen(true)}
            className="flex-row items-center gap-1 rounded-full bg-pastel-info px-3 py-1.5 active:opacity-80"
          >
            <Text className="text-xs font-semibold text-primary">Switch</Text>
            <Icon as={ChevronDown} size={13} className="text-primary" />
          </Pressable>
        </View>
      </Card>

      {/* Preferences */}
      <View className="gap-1.5">
        <Text className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Preferences
        </Text>
        <Card className="gap-0 overflow-hidden rounded-2xl border border-border/75 bg-card py-0 shadow-none">
          <View className="flex-row items-center gap-3 px-4 py-3">
            <View className="size-9 items-center justify-center rounded-xl bg-secondary/75">
              <Icon as={Smile} size={17} className="text-foreground" />
            </View>
            <Text className="flex-1 text-sm font-semibold text-foreground">
              Appearance
            </Text>
            <View className="flex-row items-center rounded-full bg-secondary p-0.5">
              {APPEARANCE_OPTIONS.map((option) => {
                const active = themePreference === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${option.label} appearance`}
                    onPress={() => setThemePreference(option.value)}
                    className={cn(
                      "rounded-full px-2.5 py-1",
                      active && "bg-brand-navy",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-xs",
                        active
                          ? "font-semibold text-white"
                          : "font-medium text-muted-foreground",
                      )}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            onPress={() => router.push("/notification-preferences")}
            className="flex-row items-center gap-3 border-t border-border/60 px-4 py-3.5 active:bg-secondary/50"
          >
            <View className="size-9 items-center justify-center rounded-xl bg-secondary/75">
              <Icon as={Bell} size={17} className="text-foreground" />
            </View>
            <Text className="flex-1 text-sm font-semibold text-foreground">
              Notifications
            </Text>
            <Icon
              as={ChevronRight}
              size={16}
              className="text-muted-foreground"
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Password & security"
            onPress={() => setSecuritySheetOpen(true)}
            className="flex-row items-center gap-3 border-t border-border/60 px-4 py-3.5 active:bg-secondary/50"
          >
            <View className="size-9 items-center justify-center rounded-xl bg-secondary/75">
              <Icon as={Lock} size={17} className="text-foreground" />
            </View>
            <Text className="flex-1 text-sm font-semibold text-foreground">
              Password & security
            </Text>
            <Icon
              as={ChevronRight}
              size={16}
              className="text-muted-foreground"
            />
          </Pressable>
        </Card>
      </View>

      <SectionGroup title="Personal" rows={personalRows} />
      <SectionGroup title="Workspace tools" rows={workspaceRows} />
      <SectionGroup title="History & recovery" rows={historyRows} />
      <SectionGroup title="Support" rows={supportRows} />

      {/* Sign out */}
      <Button
        variant="outline"
        className="mt-1 h-12 gap-2 rounded-2xl border-destructive/20 bg-card shadow-none sm:h-12"
        onPress={() => {
          void signOut().then(() => {
            router.replace("/sign-in");
          });
        }}
      >
        <Icon as={LogOut} size={17} className="text-destructive" />
        <Text className="text-sm font-semibold text-destructive">Sign out</Text>
      </Button>

      {/* Switch Workspace Bottom Sheet */}
      <Dialog open={workspaceSheetOpen} onOpenChange={setWorkspaceSheetOpen}>
        <DialogContent variant="sheet" className="gap-3 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-bold text-foreground">
              Switch workspace
            </DialogTitle>
          </DialogHeader>
          <ScrollView
            className="max-h-80"
            showsVerticalScrollIndicator={false}
          >
            {workspaceList.map((ws) => {
              const isCurrent = ws.id === selectedWorkspace.id;
              return (
                <Pressable
                  key={ws.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isCurrent }}
                  onPress={() => {
                    selectWorkspace(ws.id);
                    setWorkspaceSheetOpen(false);
                  }}
                  className="flex-row items-center gap-3 border-b border-border/60 py-3 active:bg-secondary/40"
                >
                  <View
                    className={cn(
                      "size-10 items-center justify-center rounded-full",
                      isCurrent ? "bg-pastel-info" : "bg-secondary",
                    )}
                  >
                    <Text
                      className={cn(
                        "text-xs font-bold",
                        isCurrent ? "text-primary" : "text-foreground",
                      )}
                    >
                      {workspaceInitials(ws.name, ws.initials)}
                    </Text>
                  </View>
                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text
                      numberOfLines={1}
                      className="text-sm font-bold text-foreground"
                    >
                      {ws.name}
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="text-xs text-muted-foreground"
                    >
                      {isCurrent
                        ? `${dynamicRoleLabel} · current`
                        : "Business unit"}
                    </Text>
                  </View>
                  {isCurrent ? (
                    <Icon as={Check} size={18} className="text-primary" />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setWorkspaceSheetOpen(false);
              router.push("/workspaces");
            }}
            className="flex-row items-center gap-3 pt-1 active:opacity-80"
          >
            <View className="size-10 items-center justify-center rounded-full bg-pastel-info">
              <Icon as={Plus} size={18} className="text-primary" />
            </View>
            <Text className="text-sm font-semibold text-primary">
              All workspaces
            </Text>
          </Pressable>
        </DialogContent>
      </Dialog>

      {/* Profile Details Sheet */}
      <Dialog open={profileSheetOpen} onOpenChange={setProfileSheetOpen}>
        <DialogContent variant="sheet" className="gap-4 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-bold text-foreground">
              Profile details
            </DialogTitle>
          </DialogHeader>
          <View className="items-center gap-2 py-2">
            <Avatar alt={displayName} className="size-20">
              {avatarUri ? <AvatarImage source={{ uri: avatarUri }} /> : null}
              <AvatarFallback className="bg-pastel-info">
                <Text className="text-2xl font-bold text-primary">
                  {initials}
                </Text>
              </AvatarFallback>
            </Avatar>
            <Text className="text-base font-bold text-foreground">
              {displayName}
            </Text>
            <Text className="text-xs text-muted-foreground">
              {displayEmail || "Signed in with a client access code"}
            </Text>
            <Badge
              variant="secondary"
              className="mt-1 rounded-full border-0 bg-pastel-info px-3 py-0.5"
            >
              <Text className="text-xs font-semibold text-primary">
                {dynamicRoleLabel}
              </Text>
            </Badge>
          </View>
          <Card className="gap-2 rounded-2xl border border-border/70 bg-secondary/40 p-4 shadow-none">
            <View className="flex-row justify-between gap-2">
              <Text className="text-xs text-muted-foreground">Workspace</Text>
              <Text className="text-xs font-semibold text-foreground">
                {selectedWorkspace.name}
              </Text>
            </View>
            <View className="flex-row justify-between gap-2">
              <Text className="text-xs text-muted-foreground">Access type</Text>
              <Text className="text-xs font-semibold text-foreground">
                {access === "client" ? "Client" : "Staff"}
              </Text>
            </View>
          </Card>
        </DialogContent>
      </Dialog>

      {/* Password & Security Sheet */}
      <Dialog open={securitySheetOpen} onOpenChange={setSecuritySheetOpen}>
        <DialogContent variant="sheet" className="gap-4 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-bold text-foreground">
              Password & security
            </DialogTitle>
          </DialogHeader>
          <View className="flex-row items-start gap-2.5 rounded-2xl border border-border/70 bg-secondary/40 p-3.5">
            <Icon as={ShieldCheck} size={18} className="mt-0.5 text-success" />
            <Text className="flex-1 text-xs leading-5 text-muted-foreground">
              Keep your account details and client access codes private. Use
              email verification to reset your password safely.
            </Text>
          </View>
          {access === "staff" ? (
            <Button
              variant="navy"
              className="h-11 rounded-xl"
              onPress={() => {
                setSecuritySheetOpen(false);
                router.push("/reset-password");
              }}
            >
              <Text className="text-sm font-semibold text-white">
                Reset password via email OTP
              </Text>
            </Button>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Help & Feedback Sheet */}
      <Dialog open={helpSheetOpen} onOpenChange={setHelpSheetOpen}>
        <DialogContent variant="sheet" className="gap-4 px-5 pb-6 pt-3">
          <View className="mx-auto h-1 w-10 rounded-full bg-border" />
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-bold text-foreground">
              Help & feedback
            </DialogTitle>
          </DialogHeader>
          <Card className="gap-2 rounded-2xl border border-border/70 bg-secondary/40 p-4 shadow-none">
            <View className="flex-row justify-between gap-2">
              <Text className="text-xs text-muted-foreground">App</Text>
              <Text className="text-xs font-semibold text-foreground">
                Mediusware PMS
              </Text>
            </View>
            <View className="flex-row justify-between gap-2">
              <Text className="text-xs text-muted-foreground">Version</Text>
              <Text className="text-xs font-semibold text-foreground">
                {appVersion}
              </Text>
            </View>
            <View className="flex-row justify-between gap-2">
              <Text className="text-xs text-muted-foreground">Workspace</Text>
              <Text className="text-xs font-semibold text-foreground">
                {selectedWorkspace.name}
              </Text>
            </View>
          </Card>
          <Text className="text-xs leading-5 text-muted-foreground">
            For account access issues or bug reports, contact your workspace
            administrator or SBU head.
          </Text>
        </DialogContent>
      </Dialog>
    </Page>
  );
}
