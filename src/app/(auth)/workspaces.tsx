import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { ApiFeedback } from "@/components/ui/api-feedback";
import { BrandMark } from "@/components/brand/brand-mark";
import { AuthScreen } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/radio-group";
import { Text } from "@/components/ui/text";
import { WorkspaceOption } from "@/features/auth/components/workspace-option";
import { useAuthStore } from "@/store/use-auth-store";

export default function WorkspacesScreen() {
  const workspaces = useAuthStore((s) => s.workspaces);
  const selectedWorkspace = useAuthStore((s) => s.selectedWorkspace);
  const signedIn = useAuthStore((s) => s.signedIn);
  const fetchWorkspaces = useAuthStore((s) => s.fetchWorkspaces);
  const selectWorkspace = useAuthStore((s) => s.selectWorkspace);
  const error = useAuthStore((s) => s.error);
  const [loading, setLoading] = useState(true);
  const clearError = useAuthStore((s) => s.clearError);

  const [selected, setSelected] = useState<string>(selectedWorkspace.id);
  const activeSelected = workspaces.some((w) => w.id === selected)
    ? selected
    : (workspaces[0]?.id ?? selected);

  useEffect(() => {
    if (!signedIn) {
      router.replace("/sign-in");
      return;
    }
    let mounted = true;
    void fetchWorkspaces().finally(() => {
      if (mounted) setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [fetchWorkspaces, signedIn]);

  function enter() {
    if (!signedIn || !workspaces.some((w) => w.id === activeSelected)) return;
    selectWorkspace(activeSelected);
    router.replace("/home");
  }

  return (
    <AuthScreen
      className="pt-12"
      footer={
        <Button
          variant="navy"
          size="lg"
          disabled={loading || !signedIn || !workspaces.length}
          onPress={enter}
        >
          <Text>Continue</Text>
        </Button>
      }
    >
      <View className="mb-7 items-center">
        <BrandMark size={58} />
        <Text variant="h3" className="text-foreground mt-5 text-center">
          Choose Your Workspace
        </Text>
        <Text variant="muted" className="mt-1.5 text-center text-base">
          Select a business unit to continue.
        </Text>
      </View>

      <ApiFeedback
        error={error ? new Error(error) : undefined}
        loading={loading}
        empty={
          !loading && !error && !workspaces.length
            ? "No business units are assigned to your account."
            : undefined
        }
        onRetry={() => {
          clearError();
          setLoading(true);
          void fetchWorkspaces().finally(() => setLoading(false));
        }}
      />
      <RadioGroup
        value={activeSelected}
        onValueChange={setSelected}
        className="gap-3"
        accessibilityLabel="Choose your workspace"
      >
        {workspaces.map((workspace) => (
          <WorkspaceOption
            key={workspace.id}
            workspace={workspace}
            selected={activeSelected === workspace.id}
          />
        ))}
      </RadioGroup>
    </AuthScreen>
  );
}
