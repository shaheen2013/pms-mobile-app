import { router } from "expo-router";
import { useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import {
  useChannelActions,
  useChannelMembers,
  useChannels,
} from "@/lib/api/hooks/use-communication";
import { useAuthStore } from "@/store/use-auth-store";

export function ChannelList() {
  const unitId = Number(useAuthStore((s) => s.selectedWorkspace.id));
  const projects = useBusinessUnitProjects(unitId);
  const [projectId, setProjectId] = useState<number>();
  const project =
    projects.data?.find((p) => p.id === projectId) ??
    projects.data?.find((p) => p.active) ??
    projects.data?.[0];
  const channels = useChannels(project?.id);
  const actions = useChannelActions(project?.id ?? 0);
  const general = channels.data?.find((c) => c.is_default);
  const candidates = useChannelMembers(project?.id ?? 0, general?.id ?? 0);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [members, setMembers] = useState<number[]>([]);
  const [error, setError] = useState<string>();
  function create() {
    if (!name.trim()) {
      setError("Enter a channel name.");
      return;
    }
    setError(undefined);
    actions.mutate(
      {
        kind: "create",
        input: {
          name: name.trim(),
          description: description.trim(),
          visibility,
          member_ids: visibility === "private" ? members : [],
        },
      },
      {
        onSuccess: () => {
          setOpen(false);
          setName("");
          setDescription("");
          setMembers([]);
        },
      },
    );
  }
  return (
    <View className="flex-1">
      <View className="gap-3 px-5 pb-2">
        {project ? (
          <Select
            value={{ value: String(project.id), label: project.title }}
            onValueChange={(option) => {
              if (option) {
                setProjectId(Number(option.value));
                setMembers([]);
              }
            }}
          >
            <SelectTrigger
              accessibilityLabel="Select project"
              className="rounded-xl"
            >
              <SelectValue placeholder="Select project" />
            </SelectTrigger>
            <SelectContent>
              {projects.data?.map((p) => (
                <SelectItem key={p.id} value={String(p.id)} label={p.title} />
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <ApiFeedback
          error={projects.error}
          loading={projects.isLoading}
          empty={
            !projects.isLoading && !projects.isError && !project
              ? "No projects available in this workspace."
              : undefined
          }
          onRetry={() => void projects.refetch()}
        />
        <Button
          variant="outline"
          disabled={!project}
          onPress={() => setOpen(true)}
        >
          <Text>Create channel</Text>
        </Button>
      </View>
      <FlatList
        data={channels.data ?? []}
        keyExtractor={(c) => String(c.id)}
        contentContainerClassName="gap-3 px-5 pb-8"
        refreshControl={
          <RefreshControl
            refreshing={channels.isRefetching}
            onRefresh={() => void channels.refetch()}
          />
        }
        ListHeaderComponent={
          <ApiFeedback
            error={channels.error}
            loading={channels.isLoading}
            onRetry={() => void channels.refetch()}
          />
        }
        ListEmptyComponent={
          !channels.isLoading && !channels.isError && project ? (
            <ApiFeedback empty="No channels yet." />
          ) : undefined
        }
        renderItem={({ item }) => (
          <Card className="rounded-xl py-0 shadow-none">
            <Button
              variant="ghost"
              className="h-auto flex-col items-stretch gap-1 p-4"
              onPress={() =>
                router.push({
                  pathname: "/channels/[channelId]",
                  params: {
                    channelId: String(item.id),
                    projectId: String(project!.id),
                    unitId: String(unitId),
                  },
                })
              }
            >
              <View className="flex-row items-center gap-2">
                <Text className="flex-1 font-semibold"># {item.name}</Text>
                {item.unread_count > 0 ? (
                  <Text className="text-xs font-semibold text-primary">
                    {item.unread_count} unread
                  </Text>
                ) : null}
              </View>
              <Text className="text-xs text-muted-foreground">
                {item.visibility} · {item.member_count} members
              </Text>
              <Text className="text-sm text-muted-foreground">
                {item.description}
              </Text>
            </Button>
          </Card>
        )}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85%] rounded-2xl">
          <DialogHeader>
            <DialogTitle>Create channel</DialogTitle>
          </DialogHeader>
          <Input
            maxLength={80}
              accessibilityLabel="Channel name"
            value={name}
            onChangeText={setName}
            placeholder="Channel name"
          />
          <Input
            maxLength={255}
              accessibilityLabel="Channel description"
            value={description}
            onChangeText={setDescription}
            placeholder="Description"
          />
          <View className="flex-row gap-2">
            {(["public", "private"] as const).map((v) => (
              <Button
                key={v}
                variant={visibility === v ? "navy" : "outline"}
                onPress={() => setVisibility(v)}
              >
                <Text>{v === "public" ? "Public" : "Private"}</Text>
              </Button>
            ))}
          </View>
          {visibility === "private" ? (
            <FlatList
              data={candidates.data ?? []}
              className="max-h-48"
              keyExtractor={(m) => String(m.id)}
              renderItem={({ item }) => (
                <View className="flex-row items-center gap-3 py-2">
                  <Checkbox
                    checked={members.includes(item.id)}
                    accessibilityLabel={`Invite ${item.name}`}
                    onCheckedChange={(checked) =>
                      setMembers((old) =>
                        checked
                          ? [...old, item.id]
                          : old.filter((id) => id !== item.id),
                      )
                    }
                  />
                  <Text className="flex-1 text-sm">{item.name}</Text>
                </View>
              )}
            />
          ) : null}
          <ApiFeedback
            error={
              error
                ? new Error(error)
                : (actions.error ??
                  (visibility === "private" ? candidates.error : null))
            }
          />
          <Button variant="navy" disabled={actions.isPending} onPress={create}>
            <Text>{actions.isPending ? "Creating..." : "Create channel"}</Text>
          </Button>
        </DialogContent>
      </Dialog>
    </View>
  );
}
