import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { BrandMark } from "@/components/brand/brand-mark";
import { AuthHeading, AuthScreen } from "@/components/layout/auth-screen";
import { Button } from "@/components/ui/button";
import { RadioGroup } from "@/components/ui/radio-group";
import { Text } from "@/components/ui/text";
import { WorkspaceOption } from "@/features/auth/components/workspace-option";
import { WORKSPACES } from "@/features/workspace/data";
import { useSession } from "@/features/workspace/provider";

export default function WorkspacesScreen() {
  const { session, selectWorkspace, signIn } = useSession();
  const [selected, setSelected] = useState<string>(session.workspace.id);

  function enter() {
    selectWorkspace(selected);
    if (!session.signedIn) signIn();
    router.replace("/home");
  }

  return (
    <AuthScreen
      className="pt-12"
      footer={
        <Button className="h-12 rounded-xl sm:h-12" onPress={enter}>
          <Text className="font-semibold">Continue</Text>
        </Button>
      }
    >
      <BrandMark />
      <View className="mb-8 mt-5">
        <AuthHeading
          title="Select your workspace"
          description="Choose a business unit to continue."
        />
      </View>
      <RadioGroup
        value={selected}
        onValueChange={setSelected}
        className="gap-3"
        accessibilityLabel="Choose your workspace"
      >
        {WORKSPACES.map((workspace) => (
          <WorkspaceOption
            key={workspace.id}
            workspace={workspace}
            selected={selected === workspace.id}
          />
        ))}
      </RadioGroup>
    </AuthScreen>
  );
}
