import { router, useLocalSearchParams } from "expo-router";
import {
  AlertCircle,
  CheckCircle2,
  FolderKanban,
  RotateCcw,
  Trash2,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { BlockerActions } from "@/features/blockers/blocker-actions";
import { BoardAvatars } from "@/features/boards/board-ui";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import { resolveBlockerName } from "@/lib/api/blockers";
import { getApiErrorMessage } from "@/lib/api/config";
import {
  useBlockerDetail,
  useDeleteBlocker,
  useRunBlockerAction,
} from "@/lib/api/hooks/use-boards-blockers";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/use-auth-store";

function resolvePersonObject(person: unknown) {
  const name = resolveBlockerName(person as never);
  if (!name) return null;
  if (person && typeof person === "object") {
    const raw = person as {
      id?: number | string;
      image?: string | null;
      avatar_url?: string | null;
    };
    const numericId = Number(raw.id);
    return {
      id: Number.isFinite(numericId) ? numericId : 0,
      name,
      image: raw.image ?? raw.avatar_url ?? null,
    };
  }
  return { id: 0, name, image: null };
}

export default function BlockerDetailScreen() {
  const { blockerId } = useLocalSearchParams<{ blockerId?: string }>();
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const unitId = Number(selectedWorkspace.id);
  const validId = Number(blockerId);
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const isKeyboardVisible = keyboardHeight > 0;

  const detailQuery = useBlockerDetail(unitId, validId);
  const actionMutation = useRunBlockerAction(unitId, validId);
  const deleteMutation = useDeleteBlocker(unitId);
  const [resolutionNote, setResolutionNote] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const blocker = detailQuery.data;
  const isOpen = blocker?.status === "open";
  const ownerPerson = blocker ? resolvePersonObject(blocker.owner) : null;
  const reporterPerson = blocker ? resolvePersonObject(blocker.reporter) : null;

  return (
    <FeatureScreen
      title={blocker?.title ?? "Blocker Detail"}
      subtitle={selectedWorkspace.name}
      actions={
        <Button
          variant="navyGhost"
          size="icon"
          className="size-10 rounded-full bg-white/15"
          accessibilityLabel="Delete blocker"
          onPress={() => setConfirmDeleteOpen(true)}
        >
          <Icon as={Trash2} size={18} className="text-white" />
        </Button>
      }
    >
      <View className="flex-1 bg-background">
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-3.5 px-4 pb-5 pt-4"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={detailQuery.isRefetching}
              onRefresh={() => void detailQuery.refetch()}
            />
          }
        >
          <ApiFeedback
            error={actionMutation.error ?? deleteMutation.error}
            loading={detailQuery.isLoading}
          />

          {detailQuery.isError ? (
            <View className="flex-row items-center gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/10 p-4">
              <Icon as={AlertCircle} size={18} className="text-destructive" />
              <Text className="flex-1 text-sm text-destructive">
                {getApiErrorMessage(
                  detailQuery.error,
                  "Unable to load blocker.",
                )}
              </Text>
            </View>
          ) : null}

          {blocker ? (
            <>
              {/* 1. Unified 2-Band Blocker Overview Card */}
              <View className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs shadow-black/5">
                <View className="gap-3 px-4 pb-3.5 pt-3.5">
                  {/* Top Meta Row: Status Pill & Scope */}
                  <View className="flex-row items-center justify-between gap-2">
                    <View
                      className={cn(
                        "overflow-hidden rounded-[999px] px-2.5 py-0.5",
                        isOpen ? "bg-destructive/12" : "bg-pastel-success",
                      )}
                    >
                      <Text
                        className={cn(
                          "bg-transparent text-micro font-bold uppercase",
                          isOpen ? "text-destructive" : "text-success",
                        )}
                      >
                        {blocker.status_label || blocker.status}
                      </Text>
                    </View>

                    <View className="flex-row items-center gap-1.5">
                      <Icon
                        as={FolderKanban}
                        size={12}
                        className="text-muted-foreground"
                      />
                      <Text className="text-xs font-medium text-muted-foreground">
                        {blocker.scope_label || blocker.scope}
                      </Text>
                    </View>
                  </View>

                  {/* Title & Optional Description */}
                  <View className="gap-1.5">
                    <Text className="text-base font-bold leading-6 text-foreground">
                      {blocker.title}
                    </Text>
                    {blocker.description ? (
                      <Text className="text-sm leading-5 text-muted-foreground">
                        {blocker.description}
                      </Text>
                    ) : null}
                  </View>

                  {/* "What is needed" Highlight Callout */}
                  <View className="rounded-xl border border-border/60 bg-muted/45 px-3.5 py-2.5">
                    <Text className="text-micro font-bold uppercase tracking-wider text-muted-foreground">
                      What is needed to unblock
                    </Text>
                    <Text className="mt-0.5 text-sm font-medium leading-5 text-foreground">
                      {blocker.needed || "Not specified."}
                    </Text>
                  </View>
                </View>

                {/* Tinted Footer Strip: Owner Avatar on Left, Reporter Avatar on Right */}
                <View className="flex-row items-center justify-between gap-2 border-t border-border/50 bg-muted/35 px-4 py-2.5">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-micro font-medium text-muted-foreground">
                      Owner:
                    </Text>
                    {ownerPerson ? (
                      <BoardAvatars people={[ownerPerson]} max={3} />
                    ) : (
                      <Text className="text-xs font-medium text-muted-foreground">
                        Unassigned
                      </Text>
                    )}
                  </View>

                  {reporterPerson ? (
                    <View className="flex-row items-center gap-2">
                      <Text className="text-micro font-medium text-muted-foreground">
                        By:
                      </Text>
                      <BoardAvatars people={[reporterPerson]} max={3} />
                    </View>
                  ) : null}
                </View>
              </View>

              {/* 2. Follow-up & Decisions Card */}
              <BlockerActions unitId={unitId} blocker={blocker} />
            </>
          ) : null}
        </ScrollView>

        {/* Balanced Sticky Bottom Resolution / Reopen Bar */}
        {blocker ? (
          <View
            style={{
              paddingBottom: isKeyboardVisible
                ? 12
                : Math.max(insets.bottom, 12),
            }}
            className="border-t border-border/80 bg-card px-4 pt-3 shadow-sm shadow-black/5"
          >
            {isOpen ? (
              <View className="gap-2.5">
                <Input
                  value={resolutionNote}
                  onChangeText={setResolutionNote}
                  placeholder="Add resolution note (optional)..."
                  className="h-11 rounded-xl border-border/80 bg-background px-3.5"
                />
                <Button
                  variant="navy"
                  className="h-11 w-full gap-2 rounded-xl"
                  disabled={actionMutation.isPending}
                  onPress={() =>
                    actionMutation.mutate({
                      kind: "resolve",
                      body: {
                        confirm: true,
                        ...(resolutionNote.trim()
                          ? { note: resolutionNote.trim() }
                          : {}),
                      },
                    })
                  }
                >
                  <Icon as={CheckCircle2} size={17} className="text-white" />
                  <Text className="text-sm font-semibold text-white">
                    {actionMutation.isPending
                      ? "Resolving..."
                      : "Mark as Resolved"}
                  </Text>
                </Button>
              </View>
            ) : (
              <Button
                variant="outline"
                className="h-11 w-full gap-2 rounded-xl border-border/80 bg-background"
                disabled={actionMutation.isPending}
                onPress={() => actionMutation.mutate({ kind: "reopen" })}
              >
                <Icon as={RotateCcw} size={16} className="text-primary" />
                <Text className="text-sm font-semibold text-foreground">
                  {actionMutation.isPending
                    ? "Reopening..."
                    : "Reopen Blocker"}
                </Text>
              </Button>
            )}
          </View>
        ) : null}
      </View>

      <ConfirmAlertDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Delete blocker?"
        description="This blocker will be permanently removed."
        confirmLabel="Delete"
        tone="destructive"
        pending={deleteMutation.isPending}
        error={deleteMutation.error}
        onConfirm={() => {
          void deleteMutation
            .mutateAsync(validId)
            .then(() => {
              setConfirmDeleteOpen(false);
              router.back();
            })
            .catch(() => {
              /* Error surfaced in ConfirmAlertDialog via deleteMutation.error */
            });
        }}
      />
    </FeatureScreen>
  );
}
