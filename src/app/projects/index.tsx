import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  FolderKanban,
  Search,
  Star,
} from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { getApiErrorMessage } from "@/lib/api/config";
import { useBusinessUnitProjects } from "@/lib/api/hooks/use-business-units";
import { useAuthStore } from "@/store/use-auth-store";

export default function ProjectsListScreen() {
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const parsedUnitId = Number(selectedWorkspace.id);
  const unitId =
    Number.isFinite(parsedUnitId) && parsedUnitId > 0 ? parsedUnitId : undefined;

  const { data, isLoading, isRefetching, isError, error, refetch } =
    useBusinessUnitProjects(unitId);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"active" | "all">("active");

  const projects = (data ?? []).filter((p) => {
    if (filter === "active" && !p.active) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      (p.description ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <View className="flex-1 bg-muted">
      <StatusBar style="light" />
      <View className="mx-auto w-full max-w-2xl flex-1 bg-brand-navy">
        <SafeAreaView
          edges={["top"]}
          className="flex-row items-center gap-3 px-4 py-3"
        >
          <Button
            variant="ghost"
            size="icon"
            className="size-10 rounded-full bg-white/10"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={20} className="text-white" />
          </Button>
          <View className="flex-1">
            <Text className="text-base font-bold text-white">Projects</Text>
            <Text className="text-xs text-blue-200">
              {selectedWorkspace.name}
            </Text>
          </View>
        </SafeAreaView>

        <View className="flex-1 overflow-hidden rounded-t-2xl bg-background">
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-4 px-5 pb-10 pt-5"
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={isRefetching}
                onRefresh={() => void refetch()}
              />
            }
          >
            <View className="border-input bg-card h-12 flex-row items-center rounded-xl border px-3.5">
              <Icon
                as={Search}
                size={18}
                className="text-muted-foreground mr-2.5"
              />
              <Input
                value={search}
                onChangeText={setSearch}
                placeholder="Search projects..."
                className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm shadow-none sm:h-full"
              />
            </View>

            <Tabs
              value={filter}
              onValueChange={(next) =>
                setFilter(next === "all" ? "all" : "active")
              }
            >
              <TabsList className="w-full">
                <TabsTrigger value="active" className="flex-1">
                  <Text>Active</Text>
                </TabsTrigger>
                <TabsTrigger value="all" className="flex-1">
                  <Text>All Projects</Text>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {isError ? (
              <Card className="rounded-2xl border-destructive/30 bg-destructive/5 py-0 shadow-none">
                <CardContent className="gap-3 p-4">
                  <View className="flex-row items-center gap-2">
                    <Icon
                      as={AlertCircle}
                      size={18}
                      className="text-destructive"
                    />
                    <Text className="flex-1 text-sm text-destructive">
                      {getApiErrorMessage(error, "Unable to load projects.")}
                    </Text>
                  </View>
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => void refetch()}
                  >
                    <Text>Retry</Text>
                  </Button>
                </CardContent>
              </Card>
            ) : null}

            {isLoading && !data ? (
              <View className="gap-3">
                <Card className="h-20 rounded-2xl border-border/50 bg-muted/40 py-0 shadow-none" />
                <Card className="h-20 rounded-2xl border-border/50 bg-muted/40 py-0 shadow-none" />
                <Card className="h-20 rounded-2xl border-border/50 bg-muted/40 py-0 shadow-none" />
              </View>
            ) : null}

            {projects.map((project) => (
              <Card
                key={project.id}
                className="rounded-2xl border-border/70 py-0 shadow-none"
              >
                <Button
                  variant="ghost"
                  className="h-auto justify-start gap-3 rounded-2xl p-4"
                  onPress={() => router.push(`/projects/${project.id}`)}
                >
                  <View className="size-10 items-center justify-center rounded-xl bg-primary/10">
                    <Icon as={FolderKanban} size={20} className="text-primary" />
                  </View>
                  <View className="flex-1 gap-1">
                    <View className="flex-row items-center gap-2">
                      <Text
                        className="flex-1 text-sm font-semibold"
                        numberOfLines={1}
                      >
                        {project.title}
                      </Text>
                      {project.is_favorite ? (
                        <Icon as={Star} size={14} className="text-warning" />
                      ) : null}
                    </View>
                    <View className="flex-row items-center gap-2">
                      <Badge
                        variant="secondary"
                        className={
                          project.active
                            ? "border-0 bg-success/12 px-2 py-0.5"
                            : "border-0 bg-muted px-2 py-0.5"
                        }
                      >
                        <Text
                          className={
                            project.active
                              ? "text-[10px] font-semibold text-success"
                              : "text-[10px] font-medium text-muted-foreground"
                          }
                        >
                          {project.active ? "Active" : "Inactive"}
                        </Text>
                      </Badge>
                      {project.description ? (
                        <Text
                          className="flex-1 text-xs text-muted-foreground"
                          numberOfLines={1}
                        >
                          {project.description}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <Icon
                    as={ChevronRight}
                    size={18}
                    className="text-muted-foreground"
                  />
                </Button>
              </Card>
            ))}

            {!isLoading && !isError && projects.length === 0 ? (
              <Card className="rounded-2xl py-0 shadow-none">
                <CardContent className="items-center p-6">
                  <Text className="text-sm text-muted-foreground">
                    No matching projects found.
                  </Text>
                </CardContent>
              </Card>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </View>
  );
}
