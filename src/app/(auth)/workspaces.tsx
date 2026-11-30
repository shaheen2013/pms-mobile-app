import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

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
  const signIn = useAuthStore((s) => s.signIn);

  const [selected, setSelected] = useState<string>(selectedWorkspace.id);
  const activeSelected = workspaces.some((w) => w.id === selected)
    ? selected
    : (workspaces[0]?.id ?? selected);

  useEffect(() => {
    void fetchWorkspaces();
  }, [fetchWorkspaces]);

  function enter() {
    selectWorkspace(activeSelected);
    if (!signedIn) signIn();
    router.replace("/home");
  }

  return (
    <AuthScreen
      className="pt-12"
      footer={
        <Button
          className="h-[52px] rounded-xl bg-[#0B2E5B] active:bg-[#092447] sm:h-[52px]"
          onPress={enter}
        >
          <Text className="text-[16px] font-semibold text-white">Continue</Text>
        </Button>
      }
    >
      <View className="mb-7 items-center">
        <BrandMark size={58} />
        <Text
          role="heading"
          aria-level={1}
          className="mt-5 text-center text-[24px] font-bold tracking-tight text-[#0F172A]"
        >
          Choose Your Workspace
        </Text>
        <Text className="mt-1.5 text-center text-[15px] text-[#64748B]">
          Select a business unit to continue.
        </Text>
      </View>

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
