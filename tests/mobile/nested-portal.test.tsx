import { afterEach, expect, test } from "@jest/globals";
import { cleanup, render } from "@testing-library/react-native";
import { Portal, PortalHost } from "@rn-primitives/portal";
import type { PropsWithChildren } from "react";
import { Text, View } from "react-native";

function NestedPortal({ children }: PropsWithChildren) {
  return (
    <Portal name="task-select-portal" hostName="app-portals">
      {children}
    </Portal>
  );
}

function DialogPortal() {
  return (
    <Portal name="task-dialog-portal" hostName="create-task-dialog">
      <View>
        <Text>Task dialog</Text>
        <NestedPortal>
          <Text>Task select</Text>
        </NestedPortal>
      </View>
    </Portal>
  );
}

afterEach(async () => {
  await cleanup();
});

test("nested task dialogs and selectors can use separate portal hosts", async () => {
  const screen = await render(
    <>
      <DialogPortal />
      <PortalHost name="create-task-dialog" />
      <PortalHost name="app-portals" />
    </>,
  );

  expect(await screen.findByText("Task dialog")).toBeTruthy();
  expect(await screen.findByText("Task select")).toBeTruthy();
});
