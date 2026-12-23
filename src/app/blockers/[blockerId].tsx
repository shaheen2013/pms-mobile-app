import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  RotateCcw,
  Trash2,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { ConfirmAlertDialog } from "@/components/ui/confirm-action";
import { BlockerActions } from "@/features/blockers/blocker-actions";
import { resolveBlockerName } from "@/lib/api/blockers";
import { getApiErrorMessage } from "@/lib/api/config";
import {
  useBlockerDetail,
  useDeleteBlocker,
  useRunBlockerAction,
} from "@/lib/api/hooks/use-boards-blockers";
import { useAuthStore } from "@/store/use-auth-store";

export default function BlockerDetailScreen() {
  const { blockerId } = useLocalSearchParams<{ blockerId?: string }>();
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const unitId = Number(selectedWorkspace.id);
  const validId = Number(blockerId);

  const detailQuery = useBlockerDetail(unitId, validId);
  const actionMutation = useRunBlockerAction(unitId, validId);
  const deleteMutation = useDeleteBlocker(unitId);
  const [resolutionNote, setResolutionNote] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const blocker = detailQuery.data;
  const isOpen = blocker?.status === "open";

  return (
    <View className="flex-1 bg-muted dark:bg-background">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-header-surface">
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-3 px-4 py-3"
        >
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="flex-1">
            <Text className="text-base font-bold text-white" numberOfLines={1}>
              {blocker?.title ?? "Blocker Detail"}
            </Text>
            <Text className="text-xs text-blue-200">
              {selectedWorkspace.name}
            </Text>
          </View>
          <Button
            variant="navyGhost"
            size="icon"
            className="size-10"
            accessibilityLabel="Delete blocker"
            onPress={() => setConfirmDeleteOpen(true)}
          >
            <Icon as={Trash2} size={18} className="text-white" />
          </Button>
        </SafeAreaView>

        <View className="flex-1 overflow-hidden rounded-t-2xl bg-background">
          <ScrollView
            className="flex-1"
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="gap-4 px-5 pb-10 pt-5"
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
              <Card className="rounded-2xl border-destructive/30 bg-destructive/5 py-0 shadow-none">
                <CardContent className="gap-2 p-4">
                  <View className="flex-row items-center gap-2">
                    <Icon
                      as={AlertCircle}
                      size={18}
                      className="text-destructive"
                    />
                    <Text className="flex-1 text-sm text-destructive">
                      {getApiErrorMessage(
                        detailQuery.error,
                        "Unable to load blocker.",
                      )}
                    </Text>
                  </View>
                </CardContent>
              </Card>
            ) : null}

            {blocker ? (
              <>
                <BlockerActions unitId={unitId} blocker={blocker} />
                <Card className="rounded-2xl border-border/70 py-0 shadow-none">
                  <CardContent className="gap-3 p-4">
                    <View className="flex-row items-center justify-between gap-2">
                      <Badge
                        variant="secondary"
                        className={`border-0 px-2.5 py-0.5 ${
                          isOpen ? "bg-destructive/12" : "bg-success/12"
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold uppercase ${
                            isOpen ? "text-destructive" : "text-success"
                          }`}
                        >
                          {blocker.status_label || blocker.status}
                        </Text>
                      </Badge>
                      <Text className="text-xs text-muted-foreground">
                        {blocker.scope_label || blocker.scope}
                      </Text>
                    </View>
                    <Text className="text-base font-bold">{blocker.title}</Text>
                    {blocker.description ? (
                      <Text className="text-sm leading-6 text-muted-foreground">
                        {blocker.description}
                      </Text>
                    ) : null}
                  </CardContent>
                </Card>

                <Card className="rounded-2xl border-border/70 py-0 shadow-none">
                  <CardContent className="gap-2 p-4">
                    <Text className="text-xs font-semibold text-muted-foreground">
                      What is needed
                    </Text>
                    <Text className="text-sm">
                      {blocker.needed || "Not specified."}
                    </Text>
                    <Text className="pt-2 text-xs text-muted-foreground">
                      Owner: {resolveBlockerName(blocker.owner) || "Unassigned"}{" "}
                      · Reporter: {resolveBlockerName(blocker.reporter) || "—"}
                    </Text>
                  </CardContent>
                </Card>

                {isOpen ? (
                  <Card className="rounded-2xl border-border/70 py-0 shadow-none">
                    <CardContent className="gap-3 p-4">
                      <Input
                        value={resolutionNote}
                        onChangeText={setResolutionNote}
                        placeholder="Resolution note..."
                      />
                      <Button
                        variant="navy"
                        className="gap-2"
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
                        <Icon
                          as={CheckCircle2}
                          size={17}
                          className="text-white"
                        />
                        <Text>
                          {actionMutation.isPending
                            ? "Resolving..."
                            : "Mark as Resolved"}
                        </Text>
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <Button
                    variant="outline"
                    className="gap-2"
                    disabled={actionMutation.isPending}
                    onPress={() => actionMutation.mutate({ kind: "reopen" })}
                  >
                    <Icon as={RotateCcw} size={16} className="text-primary" />
                    <Text>Reopen Blocker</Text>
                  </Button>
                )}
              </>
            ) : null}
          </ScrollView>
        </View>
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
    </View>
  );
}
