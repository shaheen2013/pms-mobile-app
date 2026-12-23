import { router } from "expo-router";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  CreditCard,
  Download,
  Kanban,
  KeyRound,
  Package,
  Settings,
} from "lucide-react-native";
import { useState } from "react";
import {
  Animated,
  Easing,
  Pressable,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useUnitPermissions } from "@/lib/api/hooks/use-permissions";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

interface WorkspaceSwitcherProps {
  memberCount?: number;
}

const WORKSPACE_SUB_OPTIONS = [
  {
    key: "billing",
    label: "Billing",
    icon: CreditCard,
    iconBg: "bg-pastel-info",
    iconColor: "text-primary",
    route: "/hours",
    permission: undefined,
  },
  {
    key: "boards",
    label: "Boards",
    icon: Kanban,
    iconBg: "bg-pastel-warning",
    iconColor: "text-warning",
    route: "/boards",
    permission: undefined,
  },
  {
    key: "products",
    label: "Products",
    icon: Package,
    iconBg: "bg-pastel-planning",
    iconColor: "text-planning",
    route: "/projects",
    permission: "pms.view_project",
  },
  {
    key: "blockers",
    label: "Blockers",
    icon: AlertTriangle,
    iconBg: "bg-destructive/12",
    iconColor: "text-destructive",
    route: "/blockers",
    permission: undefined,
  },
  {
    key: "meetings",
    label: "Meetings",
    icon: CalendarDays,
    iconBg: "bg-pastel-info",
    iconColor: "text-primary",
    route: "/meetings",
    permission: "pms.view_meeting",
  },
  {
    key: "activity",
    label: "Activity",
    icon: Activity,
    iconBg: "bg-pastel-success",
    iconColor: "text-success",
    route: "/activity",
    permission: "pms.view_notification",
  },
  {
    key: "guidance",
    label: "Guidance",
    icon: BookOpen,
    iconBg: "bg-pastel-info",
    iconColor: "text-primary",
    route: "/playbooks",
    permission: undefined,
  },
  {
    key: "credentials",
    label: "Credentials",
    icon: KeyRound,
    iconBg: "bg-pastel-warning",
    iconColor: "text-warning",
    route: "/vault",
    permission: "pms.view_productcredential",
  },
  {
    key: "export-center",
    label: "Export Center",
    icon: Download,
    iconBg: "bg-muted",
    iconColor: "text-foreground",
    route: "/export-center",
    permission: undefined,
  },
  {
    key: "settings",
    label: "Settings",
    icon: Settings,
    iconBg: "bg-muted",
    iconColor: "text-muted-foreground",
    route: "/settings",
    permission: undefined,
  },
] as const;


export function WorkspaceSwitcher({ memberCount }: WorkspaceSwitcherProps) {
  const workspaces = useAuthStore((s) => s.workspaces);
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const fetchWorkspaces = useAuthStore((s) => s.fetchWorkspaces);
  const selectWorkspace = useAuthStore((s) => s.selectWorkspace);
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const bottomInset = Math.max(insets.bottom, 12);
  const maxSheetHeight = Math.round(windowHeight * 0.78);
  const scrollMaxHeight = Math.max(200, maxSheetHeight - 96 - bottomInset);

  const [open, setOpen] = useState(false);
  const [inspectingWorkspace, setInspectingWorkspace] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [panel1Height, setPanel1Height] = useState(0);
  const [panel2Height, setPanel2Height] = useState(0);

  const inspectingUnitId = inspectingWorkspace
    ? Number(inspectingWorkspace.id)
    : 0;
  const inspectingPerms = useUnitPermissions(
    Number.isFinite(inspectingUnitId) && inspectingUnitId > 0
      ? inspectingUnitId
      : 0,
  );
  const visibleSubOptions = WORKSPACE_SUB_OPTIONS.filter(
    (item) =>
      !item.permission ||
      !inspectingPerms.isReady ||
      inspectingPerms.can(item.permission),
  );
  const workspaceList =
    workspaces.length > 0
      ? workspaces
      : selectedWorkspace.id
        ? [selectedWorkspace]
        : [];

  const [slideAnim] = useState(() => new Animated.Value(0));

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      void fetchWorkspaces();
    } else {
      slideAnim.setValue(0);
      setInspectingWorkspace(null);
      setPanel2Height(0);
    }
  }

  function openSubOptions(ws: { id: string; name: string }) {
    setInspectingWorkspace(ws);
    Animated.timing(slideAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }

  function backToWorkspaces() {
    Animated.timing(slideAnim, {
      toValue: 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) {
        setInspectingWorkspace(null);
        setPanel2Height(0);
      }
    });
  }

  function handleSelectWorkspace(id: string) {
    selectWorkspace(id);
    handleOpenChange(false);
  }

  function handleSelectSubOption(route: string) {
    if (
      inspectingWorkspace &&
      inspectingWorkspace.id !== selectedWorkspace.id
    ) {
      selectWorkspace(inspectingWorkspace.id);
    }
    handleOpenChange(false);
    router.push(route as never);
  }

  const width = containerWidth || 340;
  const listTranslateX = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -width],
  });
  const subTranslateX = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [width, 0],
  });

  const canAnimateHeight = panel1Height > 0 && panel2Height > 0;
  const animatedContainerHeight = canAnimateHeight
    ? slideAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [panel1Height, panel2Height],
      })
    : undefined;

  return (
    <>
      {/* Home Card Top Trigger Row */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Switch workspace"
        onPress={() => handleOpenChange(true)}
        className="h-auto w-full flex-row items-center justify-between bg-muted/40 px-4 py-3 active:bg-muted/70"
      >
        <View className="min-w-0 flex-1 flex-row items-center pr-2">
          <Text
            numberOfLines={1}
            className="shrink text-sm font-bold text-foreground"
          >
            {selectedWorkspace.name || "Select workspace"}
          </Text>
          {typeof memberCount === "number" ? (
            <Text className="text-xs font-normal text-muted-foreground">
              {" "}
              · {memberCount} members
            </Text>
          ) : null}
        </View>

        <View className="flex-row items-center gap-1.5">
          <Icon as={ArrowLeftRight} size={14} className="text-primary" />
          <Text className="text-sm font-semibold text-primary">Switch</Text>
        </View>
      </Pressable>

      {/* Bottom Sheet with Synchronized Height & Horizontal Slide */}
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          variant="sheet"
          className="overflow-hidden px-5 pt-3"
          style={{
            maxHeight: maxSheetHeight,
            paddingBottom: bottomInset,
          }}
        >
          <View className="mx-auto mb-2 h-1 w-10 rounded-full bg-border" />

          <Animated.View
            onLayout={(e) => setContainerWidth(e.nativeEvent.layout.width)}
            style={
              animatedContainerHeight
                ? { height: animatedContainerHeight }
                : undefined
            }
            className="relative overflow-hidden"
          >
            {/* Panel 1: Workspace List (Always stays in flow to anchor exact height) */}
            <Animated.View
              pointerEvents={inspectingWorkspace ? "none" : "auto"}
              onLayout={(e) => {
                const h = e.nativeEvent.layout.height;
                if (h > 0 && Math.abs(h - panel1Height) > 1) {
                  setPanel1Height(h);
                }
              }}
              style={{
                transform: [{ translateX: listTranslateX }],
                opacity: slideAnim.interpolate({
                  inputRange: [0, 0.7, 1],
                  outputRange: [1, 0.25, 0],
                }),
              }}
              className="gap-3"
            >
              <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
                <DialogTitle className="text-lg font-bold tracking-tight">
                  Workspaces
                </DialogTitle>
                <Text className="text-xs text-muted-foreground">
                  Tap a workspace to switch, or tap the arrow for tools
                </Text>
              </DialogHeader>

              <SheetScrollView
                style={{ maxHeight: scrollMaxHeight }}
                showsVerticalScrollIndicator={false}
                contentContainerClassName="gap-2 pb-2"
              >
                {workspaceList.map((ws) => {
                  const isActive = ws.id === selectedWorkspace.id;
                  return (
                    <View
                      key={ws.id}
                      className={cn(
                        "flex-row items-stretch overflow-hidden rounded-2xl border bg-card shadow-xs shadow-black/5",
                        isActive ? "border-primary/50" : "border-border/80",
                      )}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: isActive }}
                        onPress={() => handleSelectWorkspace(ws.id)}
                        className="min-w-0 flex-1 flex-row items-center gap-3 px-3.5 py-3 active:bg-secondary/40"
                      >
                        <View
                          className={cn(
                            "size-10 items-center justify-center rounded-xl",
                            isActive ? "bg-brand-navy" : "bg-pastel-info",
                          )}
                        >
                          <Icon
                            as={Building2}
                            size={18}
                            className={isActive ? "text-white" : "text-primary"}
                          />
                        </View>

                        <View className="min-w-0 flex-1 gap-0.5">
                          <Text
                            numberOfLines={1}
                            className="text-sm font-bold text-foreground"
                          >
                            {ws.name}
                          </Text>
                          <Text className="text-micro font-medium text-muted-foreground">
                            {isActive ? "Active workspace" : "Tap to switch"}
                          </Text>
                        </View>

                        {isActive ? (
                          <View className="size-6 items-center justify-center rounded-full bg-pastel-info">
                            <Icon
                              as={Check}
                              size={13}
                              className="text-primary"
                            />
                          </View>
                        ) : null}
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${ws.name} options`}
                        hitSlop={4}
                        onPress={() => openSubOptions(ws)}
                        className="w-12 self-stretch items-center justify-center border-l border-border/60 bg-muted/35 active:bg-muted"
                      >
                        <Icon
                          as={ChevronRight}
                          size={18}
                          className="text-foreground"
                        />
                      </Pressable>
                    </View>
                  );
                })}
              </SheetScrollView>
            </Animated.View>

            {/* Panel 2: Workspace Sub-Options (Measures natural height & animates smoothly) */}
            {inspectingWorkspace ? (
              <Animated.View
                onLayout={(e) => {
                  const h = e.nativeEvent.layout.height;
                  if (h > 0 && Math.abs(h - panel2Height) > 1) {
                    setPanel2Height(h);
                  }
                }}
                style={{
                  transform: [{ translateX: subTranslateX }],
                }}
                className="absolute inset-x-0 top-0 gap-3 bg-background"
              >
                <DialogHeader className="border-b border-border/70 pb-3 pr-10 text-left">
                  <View className="flex-row items-center gap-2.5">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Back to workspaces"
                      hitSlop={8}
                      onPress={backToWorkspaces}
                      className="size-8 items-center justify-center rounded-full bg-muted/70 active:bg-muted"
                    >
                      <Icon
                        as={ArrowLeft}
                        size={16}
                        className="text-foreground"
                      />
                    </Pressable>
                    <View className="min-w-0 flex-1">
                      <DialogTitle
                        numberOfLines={1}
                        className="text-base font-bold tracking-tight"
                      >
                        {inspectingWorkspace.name}
                      </DialogTitle>
                      <Text className="text-micro text-muted-foreground">
                        Workspace modules & settings
                      </Text>
                    </View>
                  </View>
                </DialogHeader>

                <SheetScrollView
                  style={{ maxHeight: scrollMaxHeight }}
                  showsVerticalScrollIndicator={false}
                  contentContainerClassName="gap-1.5 pb-2"
                >
                  {visibleSubOptions.map((item) => (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      onPress={() => handleSelectSubOption(item.route)}
                      className="flex-row items-center gap-3 rounded-2xl border border-border/70 bg-card px-3.5 py-2.5 active:bg-secondary/40"
                    >
                      <View
                        className={cn(
                          "size-9 items-center justify-center rounded-xl",
                          item.iconBg,
                        )}
                      >
                        <Icon
                          as={item.icon}
                          size={16}
                          className={item.iconColor}
                        />
                      </View>

                      <Text className="flex-1 text-sm font-semibold text-foreground">
                        {item.label}
                      </Text>

                      <Icon
                        as={ChevronRight}
                        size={15}
                        className="text-muted-foreground"
                      />
                    </Pressable>
                  ))}
                </SheetScrollView>
              </Animated.View>
            ) : null}
          </Animated.View>
        </DialogContent>
      </Dialog>
    </>
  );
}
