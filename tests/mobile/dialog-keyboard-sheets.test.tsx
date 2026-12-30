import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import { PortalHost } from "@rn-primitives/portal";
import { act, cleanup, fireEvent, render } from "@testing-library/react-native";
import type { PropsWithChildren } from "react";
import { Keyboard, type KeyboardEvent, Platform, StyleSheet } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import {
  Dialog,
  DialogContent,
  SheetScrollView,
  useDialogSheetMetrics,
} from "@/components/ui/dialog";
import { Text } from "@/components/ui/text";
import {
  MilestoneFormSheet,
  SprintFormSheet,
} from "@/features/milestones/milestone-sprint-sheets";

function PortalWrapper({ children }: PropsWithChildren) {
  return (
    <SafeAreaInsetsContext.Provider
      value={{ top: 44, right: 0, bottom: 34, left: 0 }}
    >
      {children}
      <PortalHost />
    </SafeAreaInsetsContext.Provider>
  );
}

function SheetMetricsProbe() {
  const metrics = useDialogSheetMetrics();
  return (
    <Text testID="sheet-metrics">
      {JSON.stringify({
        isKeyboardVisible: metrics.isKeyboardVisible,
        keyboardHeight: metrics.keyboardHeight,
        sheetBottomPadding: metrics.sheetBottomPadding,
        sheetMaxHeight: metrics.sheetMaxHeight,
      })}
    </Text>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(async () => {
  await cleanup();
});

describe("Keyboard-safe bottom sheets on Android & iOS", () => {
  test("MilestoneFormSheet shows Estimated hours, presets, and submits accurately", async () => {
    const onSubmit = jest.fn();
    const screen = await render(
      <MilestoneFormSheet
        open
        onOpenChange={jest.fn()}
        nextOrder={1}
        pending={false}
        onSubmit={onSubmit}
      />,
      { wrapper: PortalWrapper },
    );

    expect(screen.getByText("New Milestone")).toBeTruthy();
    expect(screen.getByLabelText("Estimated hours")).toBeTruthy();
    expect(screen.getByText("8h")).toBeTruthy();
    expect(screen.getByText("16h")).toBeTruthy();
    expect(screen.getByText("40h")).toBeTruthy();
    expect(screen.getByText("80h")).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText("Milestone name"),
      "Phase 2 Launch",
    );
    await fireEvent.press(screen.getByText("80h"));
    await fireEvent.press(screen.getByText("Create Milestone"));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Phase 2 Launch",
        estimated_hours: 4800,
      }),
    );
  });

  test("SprintFormSheet renders Estimated hours and submits cleanly", async () => {
    const onSubmit = jest.fn();
    const screen = await render(
      <SprintFormSheet
        open
        onOpenChange={jest.fn()}
        projectId={10}
        milestoneId={20}
        nextOrder={2}
        pending={false}
        onSubmit={onSubmit}
      />,
      { wrapper: PortalWrapper },
    );

    expect(screen.getByText("New Sprint")).toBeTruthy();
    expect(screen.getByLabelText("Sprint estimated hours")).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText("Sprint name"),
      "Sprint 12",
    );
    await fireEvent.changeText(
      screen.getByLabelText("Sprint estimated hours"),
      "24",
    );
    await fireEvent.press(screen.getByText("Create Sprint"));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Sprint 12",
        estimated_hours: 1440,
      }),
    );
  });

  test("DialogContent sheet adapts maxHeight and safe-area bottom padding when keyboard opens", async () => {
    const listeners: Record<string, ((e: KeyboardEvent) => void)[]> = {};
    const addSpy = jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((event, cb) => {
        listeners[event] = listeners[event] ?? [];
        listeners[event].push(cb as (e: KeyboardEvent) => void);
        return { remove: jest.fn() } as unknown as ReturnType<
          typeof Keyboard.addListener
        >;
      });

    const screen = await render(
      <Dialog open onOpenChange={jest.fn()}>
        <DialogContent variant="sheet">
          <SheetScrollView>
            <SheetMetricsProbe />
          </SheetScrollView>
        </DialogContent>
      </Dialog>,
      { wrapper: PortalWrapper },
    );

    const before = JSON.parse(
      screen.getByTestId("sheet-metrics").props.children as string,
    );
    expect(before.isKeyboardVisible).toBe(false);
    // Respects SafeAreaInsets bottom (34 + 12 = 46) when keyboard is closed
    expect(before.sheetBottomPadding).toBe(46);

    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    await act(async () => {
      for (const cb of listeners[showEvent] ?? []) {
        cb({ endCoordinates: { height: 320 } } as KeyboardEvent);
      }
    });

    const after = JSON.parse(
      screen.getByTestId("sheet-metrics").props.children as string,
    );
    expect(after.isKeyboardVisible).toBe(true);
    expect(after.keyboardHeight).toBe(320);
    // Tightens bottom padding above keyboard so form gets maximum visible space
    expect(after.sheetBottomPadding).toBe(10);
    expect(after.sheetMaxHeight).toBeLessThan(before.sheetMaxHeight);

    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    await act(async () => {
      for (const cb of listeners[hideEvent] ?? []) {
        cb({} as KeyboardEvent);
      }
    });

    const restored = JSON.parse(
      screen.getByTestId("sheet-metrics").props.children as string,
    );
    expect(restored.isKeyboardVisible).toBe(false);
    expect(restored.sheetBottomPadding).toBe(46);

    addSpy.mockRestore();
  });

  test("DialogOverlay root is absolutely positioned so opening a sheet never shrinks the app behind it", async () => {
    const screen = await render(
      <Dialog open onOpenChange={jest.fn()}>
        <DialogContent variant="sheet">
          <Text>Workspaces</Text>
        </DialogContent>
      </Dialog>,
      { wrapper: PortalWrapper },
    );

    const overlayRoot = screen.getByTestId("dialog-overlay-root");
    expect(StyleSheet.flatten(overlayRoot.props.style)).toMatchObject({
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    });
  });

  test("SheetScrollView respects className flex-1 instead of collapsing with flexGrow 0", async () => {
    const screen = await render(
      <Dialog open onOpenChange={jest.fn()}>
        <DialogContent variant="sheet">
          <SheetScrollView testID="flex-sheet-scroll" className="flex-1">
            <Text>Form fields</Text>
          </SheetScrollView>
        </DialogContent>
      </Dialog>,
      { wrapper: PortalWrapper },
    );

    const scroll = screen.getByTestId("flex-sheet-scroll");
    expect(StyleSheet.flatten(scroll.props.style)).toMatchObject({
      flex: 1,
    });
  });
});
