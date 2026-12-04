import { View } from "react-native";
import { Page } from "@/components/layout/page";
import { FeatureScreen } from "@/components/layout/feature-screen";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Text } from "@/components/ui/text";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from "@/lib/api/hooks/use-notifications";

export default function NotificationPreferencesScreen() {
  const query = useNotificationPreferences();
  const update = useUpdateNotificationPreferences();
  const rows = query.data ?? [];
  const groups = [...new Set(rows.map((row) => row.group))];
  return (
    <FeatureScreen
      title="Notification preferences"
      subtitle="Choose the updates you receive"
    >
      <Page>
        <ApiFeedback
          error={query.error ?? update.error}
          loading={query.isLoading}
          onRetry={() => void query.refetch()}
        />
        {groups.map((group) => {
          const members = rows.filter((row) => row.group === group);
          return (
            <Card key={group} className="gap-3 rounded-xl p-4 shadow-none">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="flex-1 font-semibold">
                  {members[0].group_label}
                </Text>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={update.isPending}
                  onPress={() =>
                    update.mutate({
                      ids: members.map((row) => row.id),
                      enabled: !members.every((row) => row.is_enabled),
                    })
                  }
                >
                  <Text>
                    {members.every((row) => row.is_enabled)
                      ? "Disable all"
                      : "Enable all"}
                  </Text>
                </Button>
              </View>
              {members.map((row) => (
                <View key={row.id} className="flex-row items-center gap-3">
                  <Checkbox
                    checked={row.is_enabled}
                    disabled={update.isPending}
                    accessibilityLabel={row.event_label}
                    onCheckedChange={(enabled) =>
                      update.mutate({ ids: [row.id], enabled })
                    }
                  />
                  <Text className="flex-1 text-sm">{row.event_label}</Text>
                </View>
              ))}
            </Card>
          );
        })}
        {!query.isLoading && !query.isError && rows.length === 0 ? (
          <ApiFeedback empty="No notification preferences available." />
        ) : null}
      </Page>
    </FeatureScreen>
  );
}
