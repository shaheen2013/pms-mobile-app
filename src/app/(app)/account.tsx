import { router } from "expo-router";
import {
  BookOpen,
  Building2,
  ChevronRight,
  Clock,
  History,
  KeyRound,
  LogOut,
  Mail,
  ShieldCheck,
  Star,
  Trash2,
  Users,
  Video,
} from "lucide-react-native";
import { View } from "react-native";

import { Page, PageHeading } from "@/components/layout/page";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useAppColorScheme } from "@/hooks/use-color-scheme";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import { useUnitPermissions } from "@/lib/api/hooks/use-permissions";
import { resolveUserProfile } from "@/lib/user-profile";
import { useAuthStore } from "@/store/use-auth-store";

export default function AccountScreen() {
  const colorScheme = useAppColorScheme();
  const storedUser = useAuthStore((s) => s.user);
  const email = useAuthStore((s) => s.email);
  const access = useAuthStore((s) => s.access);
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const signOut = useAuthStore((s) => s.signOut);

  const { data: liveProfile } = useCurrentEmployee();
  const unitId = Number(selectedWorkspace.id);
  const { can, isReady, roleName, isSuperuser } = useUnitPermissions(unitId);
  const { displayName, displayEmail, initials, roleLabel, avatarUri } =
    resolveUserProfile(liveProfile ?? storedUser, access, email);
  const dynamicRoleLabel =
    roleName?.trim() || (isSuperuser ? "Superuser" : "") || roleLabel;

  const toolItems = [
    { label: "Favorites", icon: Star, route: "/favorites" as const, visible: true },
    { label: "Hours & Billing", icon: Clock, route: "/hours" as const, visible: true },
    {
      label: "Team, Roles & Clients",
      icon: Users,
      route: "/team" as const,
      visible:
        isReady &&
        (can("business_unit.view_businessunitmembership") ||
          can("business_unit.view_businessunitrole") ||
          can("pms.view_clientuser") ||
          can("pms.view_onboardclientuser")),
    },
    {
      label: "Credential Vault",
      icon: KeyRound,
      route: "/vault" as const,
      visible: !isReady || can("pms.view_productcredential"),
    },
    {
      label: "Guidance & Playbooks",
      icon: BookOpen,
      route: "/playbooks" as const,
      visible: true,
    },
    {
      label: "Meetings",
      icon: Video,
      route: "/meetings" as const,
      visible: !isReady || can("pms.view_meeting"),
    },
    {
      label: "Activity Logs",
      icon: History,
      route: "/activity" as const,
      visible: isReady && can("pms.view_notification"),
    },
    { label: "Trash & Restore", icon: Trash2, route: "/trash" as const, visible: true },
  ].filter((item) => item.visible);

  return (
    <Page nativeID="tab-panel-account">
      <PageHeading
        title="Your account"
        description="Your profile and workspace settings."
      />
      <Card className="items-center gap-3 rounded-2xl p-6 shadow-none">
        <Avatar alt={displayName} className="size-16">
          {avatarUri ? <AvatarImage source={{ uri: avatarUri }} /> : null}
          <AvatarFallback className="bg-primary/10">
            <Text className="text-2xl font-bold text-primary">{initials}</Text>
          </AvatarFallback>
        </Avatar>
        <Text className="text-lg font-semibold">{displayName}</Text>
        <Badge variant="secondary" className="border-0 bg-primary/8">
          <Text className="text-xs text-primary">{dynamicRoleLabel}</Text>
        </Badge>
      </Card>
      <Card className="gap-0 rounded-xl py-0 shadow-none">
        <View className="flex-row items-center gap-3 p-4">
          <Icon as={Mail} size={20} className="text-muted-foreground" />
          <View className="flex-1 gap-1">
            <Text className="text-xs text-muted-foreground">Email address</Text>
            <Text className="text-sm font-medium">
              {displayEmail || "Signed in with a client access code"}
            </Text>
          </View>
        </View>
        <Separator className="mx-4 w-auto" />
        <View className="flex-row items-center gap-3 p-4">
          <Icon as={Building2} size={20} className="text-muted-foreground" />
          <View className="gap-1">
            <Text className="text-xs text-muted-foreground">Workspace</Text>
            <Text className="text-sm font-medium">
              {selectedWorkspace.name}
            </Text>
          </View>
        </View>
        <Separator className="mx-4 w-auto" />
        <View className="flex-row items-center justify-between gap-3 p-4">
          <View className="gap-1">
            <Text className="text-xs text-muted-foreground">Appearance</Text>
            <Text className="text-sm font-medium">
              {colorScheme === "dark" ? "Dark mode" : "Light mode"}
            </Text>
          </View>
          <ThemeToggle showLabel />
        </View>
      </Card>
      <Button
        variant="outline"
        className="h-12 justify-start gap-3 rounded-xl px-4 shadow-none sm:h-12"
        onPress={() => router.push("/workspaces")}
      >
        <Icon as={Building2} size={19} className="text-primary" />
        <Text className="flex-1 text-sm font-semibold">Switch workspace</Text>
        <Icon as={ChevronRight} size={17} className="text-muted-foreground" />
      </Button>
      <Button
        variant="outline"
        className="h-12 rounded-xl"
        onPress={() => router.push("/notification-preferences")}
      >
        <Text>Notification preferences</Text>
      </Button>
      <Card className="gap-0 rounded-xl py-0 shadow-none">
        {toolItems.map((item, idx) => (
          <View key={item.route}>
            {idx > 0 ? <Separator className="mx-4 w-auto" /> : null}
            <Button
              variant="ghost"
              className="h-12 justify-start gap-3 rounded-xl px-4"
              onPress={() => router.push(item.route)}
            >
              <Icon as={item.icon} size={18} className="text-muted-foreground" />
              <Text className="flex-1 text-sm font-medium">{item.label}</Text>
              <Icon as={ChevronRight} size={16} className="text-muted-foreground" />
            </Button>
          </View>
        ))}
      </Card>
      <View className="flex-row items-center gap-2 px-1">
        <Icon as={ShieldCheck} size={16} className="text-success" />
        <Text className="flex-1 text-xs leading-5 text-muted-foreground">
          Keep your account details and client access codes private.
        </Text>
      </View>
      <Button
        variant="outline"
        className="mt-2 h-12 gap-2 rounded-xl border-destructive/20 shadow-none sm:h-12"
        onPress={() => {
          void signOut().then(() => {
            router.replace("/sign-in");
          });
        }}
      >
        <Icon as={LogOut} size={18} className="text-destructive" />
        <Text className="font-semibold text-destructive">Sign out</Text>
      </Button>
    </Page>
  );
}
