import * as WebBrowser from "expo-web-browser";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { Page } from "@/components/layout/page";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { SlackWorkspacePanel } from "@/features/slack/workspace-panel";
import {
  useSlackAction,
  useSlackProjects,
  useSlackWorkspaces,
} from "@/lib/api/hooks/use-slack";
import { slackApi } from "@/lib/api/slack";
import type { SlackAuthStart } from "@/lib/api/types/slack";

export default function SlackScreen() {
  const projects = useSlackProjects();
  const [picked, setPicked] = useState<string>();
  const project =
    projects.data?.find((p) => p.id === picked) ?? projects.data?.[0];
  const projectId = Number(project?.id) || 0;
  const workspaces = useSlackWorkspaces(projectId);
  const action = useSlackAction();
  const qc = useQueryClient();
  const [auth, setAuth] = useState<SlackAuthStart | null>(null);
  const [error, setError] = useState<unknown>();
  const [tab, setTab] = useState("workspaces");
  const [search, setSearch] = useState("");
  const [personRefs, setPersonRefs] = useState<Record<number, string>>({});
  const [deliveryStatus, setDeliveryStatus] = useState<"dead" | "pending">(
    "dead",
  );
  const status = useQuery({
    queryKey: ["slack", "auth", auth?.state_id],
    queryFn: ({ signal }) => {
      if (!auth?.state_id) throw new Error("Missing Slack auth state");
      return slackApi.installStatus(auth.state_id, signal);
    },
    enabled: !!auth?.state_id,
    refetchInterval: (query) =>
      query.state.data && query.state.data.status !== "pending" ? false : 2000,
  });
  const people = useQuery({
    queryKey: ["slack", "people", projectId, search],
    queryFn: ({ signal }) => slackApi.people(projectId, search, signal),
    enabled: tab === "people" && !!project?.can_manage,
  });
  const outbox = useQuery({
    queryKey: ["slack", "outbox", projectId, deliveryStatus],
    queryFn: ({ signal }) => slackApi.outbox(projectId, deliveryStatus, signal),
    enabled: tab === "deliveries" && !!project?.can_manage,
  });
  useEffect(() => {
    if (status.data?.status === "completed") {
      void qc.invalidateQueries({ queryKey: ["slack"] });
    }
  }, [status.data?.status, qc]);
  async function authorize(result: SlackAuthStart) {
    if (!/^https:\/\//.test(result.authorize_url))
      throw new Error("The server returned an invalid authorization URL.");
    setAuth(result);
    await WebBrowser.openBrowserAsync(result.authorize_url);
  }
  return (
    <FeatureScreen title="Slack" subtitle="Your connected team conversations">
      <Page>
        <ApiFeedback
          error={
            error ??
            projects.error ??
            action.error ??
            workspaces.error ??
            status.error
          }
          loading={projects.isLoading}
          onRetry={() => void projects.refetch()}
        />
        {project ? (
          <Select
            value={{ value: project.id, label: project.name }}
            onValueChange={(option) => {
              if (option) {
                setPicked(option.value);
                setPersonRefs({});
                setTab("workspaces");
              }
            }}
          >
            <SelectTrigger accessibilityLabel="Slack project">
              <SelectValue placeholder="Select project" />
            </SelectTrigger>
            <SelectContent>
              {projects.data?.map((p) => (
                <SelectItem key={p.id} value={p.id} label={p.name} />
              ))}
            </SelectContent>
          </Select>
        ) : !projects.isLoading && !projects.isError ? (
          <ApiFeedback empty="No Slack projects available." />
        ) : null}
        {auth && status.data?.status !== "completed" ? (
          <Card className="gap-2 p-4">
            <Text className="text-sm">
              {status.data?.status === "failed"
                ? status.data.error || "Authorization failed."
                : "Waiting for Slack authorization..."}
            </Text>
            <Button variant="outline" onPress={() => setAuth(null)}>
              <Text>Cancel authorization</Text>
            </Button>
          </Card>
        ) : null}
        {project?.can_manage ? (
          <>
            <Button
              disabled={
                action.isPending ||
                (!!auth && status.data?.status === "pending")
              }
              onPress={() =>
                action.mutate(() => slackApi.install(projectId).then(authorize))
              }
            >
              <Text>Connect Slack workspace</Text>
            </Button>
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="workspaces">
                  <Text className="text-xs">Workspaces</Text>
                </TabsTrigger>
                <TabsTrigger value="people">
                  <Text className="text-xs">People</Text>
                </TabsTrigger>
                <TabsTrigger value="deliveries">
                  <Text className="text-xs">Deliveries</Text>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </>
        ) : null}
        {tab === "workspaces" ? (
          <>
            <ApiFeedback loading={workspaces.isLoading} />
            {workspaces.data?.map((workspace) => (
              <SlackWorkspacePanel
                key={workspace.id}
                workspace={workspace}
                projectId={projectId}
                authorize={authorize}
              />
            ))}
            {!workspaces.isLoading &&
            !workspaces.isError &&
            project &&
            !workspaces.data?.length ? (
              <ApiFeedback empty="No Slack workspaces connected to this project." />
            ) : null}
          </>
        ) : null}
        {tab === "people" && project?.can_manage ? (
          <>
            <Input
              accessibilityLabel="Search Slack people"
              placeholder="Search people"
              value={search}
              onChangeText={setSearch}
            />
            <ApiFeedback error={people.error} loading={people.isLoading} />
            {people.data?.map((person) => (
              <Card key={person.id} className="gap-3 p-4">
                <Text className="font-semibold">
                  {person.display_name || person.real_name}
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {person.email}
                </Text>
                <Input
                  accessibilityLabel={`ERP user reference for ${person.display_name}`}
                  placeholder="ERP user reference"
                  value={personRefs[person.id] ?? person.linked_user_ref}
                  onChangeText={(value) =>
                    setPersonRefs((old) => ({ ...old, [person.id]: value }))
                  }
                />
                <View className="flex-row gap-2">
                  <Button
                    disabled={action.isPending}
                    onPress={() => {
                      const ref = (
                        personRefs[person.id] ?? person.linked_user_ref
                      ).trim();
                      if (!ref) {
                        setError(new Error("Enter an ERP user reference."));
                        return;
                      }
                      setError(undefined);
                      action.mutate(() => slackApi.linkPerson(person.id, ref));
                    }}
                  >
                    <Text>Link user</Text>
                  </Button>
                  <Button
                    variant="outline"
                    disabled={action.isPending}
                    onPress={() =>
                      action.mutate(() => slackApi.refreshPerson(person.id))
                    }
                  >
                    <Text>Refresh</Text>
                  </Button>
                </View>
              </Card>
            ))}
          </>
        ) : null}
        {tab === "deliveries" && project?.can_manage ? (
          <>
            <View className="flex-row gap-2">
              {(["dead", "pending"] as const).map((s) => (
                <Button
                  key={s}
                  variant={s === deliveryStatus ? "secondary" : "outline"}
                  onPress={() => setDeliveryStatus(s)}
                >
                  <Text>{s === "dead" ? "Failed" : "Pending"}</Text>
                </Button>
              ))}
              <Button
                disabled={action.isPending}
                onPress={() =>
                  action.mutate(() => slackApi.runOutbox(projectId))
                }
              >
                <Text>Process queue</Text>
              </Button>
            </View>
            <ApiFeedback error={outbox.error} loading={outbox.isLoading} />
            {outbox.data?.map((event) => (
              <Card key={event.id} className="gap-2 p-4">
                <Text className="text-sm">
                  Message #{event.message} · {event.status} · {event.attempts}{" "}
                  attempts
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {event.last_error}
                </Text>
                <Button
                  variant="outline"
                  disabled={action.isPending}
                  onPress={() =>
                    action.mutate(() => slackApi.retryEvent(event.id))
                  }
                >
                  <Text>Retry delivery</Text>
                </Button>
              </Card>
            ))}
          </>
        ) : null}
      </Page>
    </FeatureScreen>
  );
}
