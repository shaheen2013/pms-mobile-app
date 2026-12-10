import { afterEach, describe, expect, jest, test } from "@jest/globals";
import { PortalHost } from "@rn-primitives/portal";
import { cleanup, fireEvent, render } from "@testing-library/react-native";
import { useState } from "react";
import {
  DateTimePickerField,
  formatDateLabel,
  formatTime12h,
  parseDateTimeValue,
  todayIsoDate,
} from "@/components/ui/date-time-picker";

function Harness({
  initial = "",
  mode = "date",
  minDate,
  compact,
  onExternalChange,
}: {
  initial?: string;
  mode?: "date" | "datetime";
  minDate?: string;
  compact?: boolean;
  onExternalChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <DateTimePickerField
        mode={mode}
        label={mode === "datetime" ? "Work ended at" : "Start date"}
        placeholder="Select date"
        accessibilityLabel="Picker trigger"
        value={value}
        minDate={minDate}
        compact={compact}
        onChange={(next) => {
          setValue(next);
          onExternalChange?.(next);
        }}
      />
      <PortalHost />
    </>
  );
}

describe("DateTimePickerField", () => {
  afterEach(async () => {
    await cleanup();
  });

  test("parses and formats dates and 12h times accurately", () => {
    expect(parseDateTimeValue("2026-12-07")).toMatchObject({
      date: "2026-12-07",
      year: 2026,
      monthIndex: 11,
      day: 7,
    });
    expect(parseDateTimeValue("2026-12-07T16:45")).toMatchObject({
      date: "2026-12-07",
      hour24: 16,
      minute: 45,
    });
    expect(parseDateTimeValue("2026-02-30")).toBeNull();
    expect(formatDateLabel("2026-12-07", true)).toBe("Dec 7, 2026");
    expect(formatDateLabel("2026-12-07", false)).toBe("Mon, Dec 7, 2026");
    expect(formatTime12h(0, 5)).toBe("12:05 AM");
    expect(formatTime12h(15, 30)).toBe("3:30 PM");
  });

  test("opens calendar sheet on tap, picks day via month navigation, and clears", async () => {
    const onChange = jest.fn();
    const screen = await render(
      <Harness initial="2026-11-10" compact onExternalChange={onChange} />,
    );

    expect(screen.getByText("Nov 10, 2026")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Picker trigger"));
    await fireEvent.press(await screen.findByLabelText("Next month"));
    await fireEvent.press(await screen.findByLabelText("Select 2026-12-20"));
    await fireEvent.press(screen.getByLabelText("Confirm date"));

    expect(onChange).toHaveBeenCalledWith("2026-12-20");
    expect(screen.getByText("Dec 20, 2026")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Clear Picker trigger"));
    expect(onChange).toHaveBeenLastCalledWith("");
    expect(screen.getByText("Select date")).toBeTruthy();
  });

  test("respects minDate constraint and quick presets", async () => {
    const onChange = jest.fn();
    const today = todayIsoDate();
    const screen = await render(
      <Harness
        initial="2026-12-10"
        minDate="2026-12-10"
        onExternalChange={onChange}
      />,
    );

    await fireEvent.press(screen.getByLabelText("Picker trigger"));
    const blockedDay = await screen.findByLabelText("Select 2026-12-05");
    expect(blockedDay.props.accessibilityState?.disabled).toBe(true);
    await fireEvent.press(blockedDay);
    await fireEvent.press(screen.getByLabelText("Confirm date"));

    expect(onChange).toHaveBeenLastCalledWith("2026-12-10");

    onChange.mockClear();
    const presetScreen = await render(<Harness onExternalChange={onChange} />);
    await fireEvent.press(
      presetScreen.getAllByLabelText("Picker trigger").at(-1)!,
    );
    await fireEvent.press(await presetScreen.findByText("Today"));
    expect(onChange).toHaveBeenCalledWith(today);
  });

  test("supports datetime mode with interactive hour, minute preset, and AM/PM controls", async () => {
    const onChange = jest.fn();
    const screen = await render(
      <Harness
        mode="datetime"
        initial="2026-12-07T09:00"
        onExternalChange={onChange}
      />,
    );

    expect(screen.getByText("9:00 AM")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Picker trigger"));
    await fireEvent.press(await screen.findByLabelText("PM"));
    await fireEvent.press(screen.getByLabelText("Increase hour"));
    await fireEvent.press(screen.getByText(":30"));
    await fireEvent.press(screen.getByLabelText("Confirm date"));

    expect(onChange).toHaveBeenCalledWith("2026-12-07T22:30");
    expect(Number.isFinite(Date.parse("2026-12-07T22:30"))).toBe(true);
  });
});
