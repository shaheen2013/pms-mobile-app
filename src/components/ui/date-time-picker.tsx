import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Minus,
  Plus,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
const WEEKDAYS_LONG = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
const MINUTE_PRESETS = [0, 15, 30, 45] as const;

export type DateTimePickerMode = "date" | "datetime";

interface ParsedDateTime {
  date: string;
  year: number;
  monthIndex: number;
  day: number;
  hour24: number;
  minute: number;
}

interface CalendarCell {
  iso: string;
  year: number;
  monthIndex: number;
  day: number;
  inCurrentMonth: boolean;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Format local year, 0-based month, and day into canonical `YYYY-MM-DD`. */
export function toIsoDate(
  year: number,
  monthIndex: number,
  day: number,
): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

/** Return today's local calendar date in `YYYY-MM-DD`. */
export function todayIsoDate(now = new Date()): string {
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Offset a `YYYY-MM-DD` date string by a number of local calendar days. */
export function addDaysIso(isoDate: string, deltaDays: number): string {
  const parsed = parseIsoDateOnly(isoDate);
  const base = parsed
    ? new Date(parsed.year, parsed.monthIndex, parsed.day)
    : new Date();
  const next = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + deltaDays,
  );
  return toIsoDate(next.getFullYear(), next.getMonth(), next.getDate());
}

function parseIsoDateOnly(
  value: string,
): { year: number; monthIndex: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const check = new Date(year, monthIndex, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== monthIndex ||
    check.getDate() !== day
  ) {
    return null;
  }
  return { year, monthIndex, day };
}

/** Parse either `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm...` / ISO-8601 strings into local fields. */
export function parseDateTimeValue(value: string): ParsedDateTime | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const dateOnly = parseIsoDateOnly(trimmed);
  if (dateOnly) {
    return {
      date: trimmed,
      ...dateOnly,
      hour24: 9,
      minute: 0,
    };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;

  const localDateTimeMatch =
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
  if (localDateTimeMatch) {
    const year = Number(localDateTimeMatch[1]);
    const monthIndex = Number(localDateTimeMatch[2]) - 1;
    const day = Number(localDateTimeMatch[3]);
    const hour24 = Number(localDateTimeMatch[4]);
    const minute = Number(localDateTimeMatch[5]);
    const check = new Date(year, monthIndex, day, hour24, minute);
    if (
      check.getFullYear() !== year ||
      check.getMonth() !== monthIndex ||
      check.getDate() !== day ||
      hour24 > 23 ||
      minute > 59
    ) {
      return null;
    }
    return {
      date: toIsoDate(year, monthIndex, day),
      year,
      monthIndex,
      day,
      hour24,
      minute,
    };
  }

  const timestamp = Date.parse(trimmed);
  if (!Number.isFinite(timestamp)) return null;
  const dt = new Date(timestamp);
  return {
    date: toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate()),
    year: dt.getFullYear(),
    monthIndex: dt.getMonth(),
    day: dt.getDate(),
    hour24: dt.getHours(),
    minute: dt.getMinutes(),
  };
}

/** Format a `YYYY-MM-DD` string as `Dec 7, 2026` or `Mon, Dec 7, 2026`. */
export function formatDateLabel(dateIso: string, compact = false): string {
  const parsed = parseIsoDateOnly(dateIso);
  if (!parsed) return dateIso;
  const dt = new Date(parsed.year, parsed.monthIndex, parsed.day);
  const base = `${MONTHS_SHORT[parsed.monthIndex]} ${parsed.day}, ${parsed.year}`;
  if (compact) return base;
  return `${WEEKDAYS_LONG[dt.getDay()]}, ${base}`;
}

/** Format 24-hour time components cleanly into 12-hour `h:mm AM/PM`. */
export function formatTime12h(hour24: number, minute: number): string {
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${pad2(minute)} ${period}`;
}

function relativeDateTag(dateIso: string): string | null {
  const today = todayIsoDate();
  if (dateIso === today) return "Today";
  if (dateIso === addDaysIso(today, 1)) return "Tomorrow";
  if (dateIso === addDaysIso(today, -1)) return "Yesterday";
  return null;
}

function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startOffset = firstOfMonth.getDay();
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(year, monthIndex, 1 - startOffset + i);
    const cellYear = dt.getFullYear();
    const cellMonth = dt.getMonth();
    const cellDay = dt.getDate();
    cells.push({
      iso: toIsoDate(cellYear, cellMonth, cellDay),
      year: cellYear,
      monthIndex: cellMonth,
      day: cellDay,
      inCurrentMonth: cellYear === year && cellMonth === monthIndex,
    });
  }
  return cells;
}

function toOutputValue(
  dateIso: string,
  hour24: number,
  minute: number,
  mode: DateTimePickerMode,
): string {
  if (!dateIso) return "";
  if (mode === "date") return dateIso;
  return `${dateIso}T${pad2(hour24)}:${pad2(minute)}`;
}

function isDateDisabled(
  dateIso: string,
  minDate?: string,
  maxDate?: string,
): boolean {
  if (minDate && dateIso < minDate) return true;
  if (maxDate && dateIso > maxDate) return true;
  return false;
}

/**
 * Interactive tap-to-open calendar & optional time picker field with bottom
 * sheet modal, quick date/time presets, month/year switcher, and range bands.
 */
export function DateTimePickerField({
  value,
  onChange,
  mode = "date",
  label,
  placeholder = "Select date",
  accessibilityLabel,
  minDate,
  maxDate,
  rangeStart,
  rangeEnd,
  compact = false,
  disabled = false,
  isDue = false,
  clearable = true,
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  mode?: DateTimePickerMode;
  label?: string;
  placeholder?: string;
  accessibilityLabel: string;
  minDate?: string;
  maxDate?: string;
  rangeStart?: string;
  rangeEnd?: string;
  compact?: boolean;
  disabled?: boolean;
  isDue?: boolean;
  clearable?: boolean;
  className?: string;
}) {
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [showMonthYearGrid, setShowMonthYearGrid] = useState(false);

  const parsedValue = useMemo(() => parseDateTimeValue(value), [value]);
  const normalizedMin = useMemo(
    () => (minDate ? parseDateTimeValue(minDate)?.date : undefined),
    [minDate],
  );
  const normalizedMax = useMemo(
    () => (maxDate ? parseDateTimeValue(maxDate)?.date : undefined),
    [maxDate],
  );

  const today = todayIsoDate();
  const [draftDate, setDraftDate] = useState<string>(
    parsedValue?.date ?? today,
  );
  const [draftHour24, setDraftHour24] = useState<number>(
    parsedValue?.hour24 ?? 9,
  );
  const [draftMinute, setDraftMinute] = useState<number>(
    parsedValue?.minute ?? 0,
  );
  const [cursorYear, setCursorYear] = useState<number>(
    parsedValue?.year ?? new Date().getFullYear(),
  );
  const [cursorMonth, setCursorMonth] = useState<number>(
    parsedValue?.monthIndex ?? new Date().getMonth(),
  );

  function openSheet() {
    if (disabled) return;
    const now = new Date();
    const initial = parseDateTimeValue(value);
    let initialDate = initial?.date ?? todayIsoDate(now);
    if (normalizedMin && initialDate < normalizedMin) {
      initialDate = normalizedMin;
    }
    if (normalizedMax && initialDate > normalizedMax) {
      initialDate = normalizedMax;
    }
    const anchor = parseIsoDateOnly(initialDate);
    setDraftDate(initialDate);
    setDraftHour24(initial?.hour24 ?? (mode === "datetime" ? now.getHours() : 9));
    setDraftMinute(
      initial?.minute ?? (mode === "datetime" ? now.getMinutes() : 0),
    );
    setCursorYear(anchor?.year ?? now.getFullYear());
    setCursorMonth(anchor?.monthIndex ?? now.getMonth());
    setShowMonthYearGrid(false);
    setOpen(true);
  }

  function shiftMonth(delta: number) {
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  }

  function selectDraftDate(cell: CalendarCell) {
    if (isDateDisabled(cell.iso, normalizedMin, normalizedMax)) return;
    setDraftDate(cell.iso);
    setCursorYear(cell.year);
    setCursorMonth(cell.monthIndex);
  }

  function applyQuickPreset(
    targetDate: string,
    hour24?: number,
    minute?: number,
  ) {
    if (isDateDisabled(targetDate, normalizedMin, normalizedMax)) return;
    const parsed = parseIsoDateOnly(targetDate);
    if (parsed) {
      setCursorYear(parsed.year);
      setCursorMonth(parsed.monthIndex);
    }
    setDraftDate(targetDate);
    if (typeof hour24 === "number") setDraftHour24(hour24);
    if (typeof minute === "number") setDraftMinute(minute);
    if (mode === "date") {
      onChange(targetDate);
      setOpen(false);
    }
  }

  function confirmSelection() {
    onChange(toOutputValue(draftDate, draftHour24, draftMinute, mode));
    setOpen(false);
  }

  function clearValue() {
    onChange("");
    setOpen(false);
  }

  const cells = useMemo(
    () => buildMonthGrid(cursorYear, cursorMonth),
    [cursorYear, cursorMonth],
  );

  const effectiveRangeStart = rangeStart || (draftDate && !rangeEnd ? draftDate : "");
  const effectiveRangeEnd = rangeEnd || (draftDate && !rangeStart ? draftDate : "");
  const rangeLow =
    effectiveRangeStart && effectiveRangeEnd
      ? effectiveRangeStart <= effectiveRangeEnd
        ? effectiveRangeStart
        : effectiveRangeEnd
      : "";
  const rangeHigh =
    effectiveRangeStart && effectiveRangeEnd
      ? effectiveRangeStart <= effectiveRangeEnd
        ? effectiveRangeEnd
        : effectiveRangeStart
      : "";

  const displayDateText = parsedValue
    ? formatDateLabel(parsedValue.date, compact)
    : "";
  const displayTimeText =
    parsedValue && mode === "datetime"
      ? formatTime12h(parsedValue.hour24, parsedValue.minute)
      : "";
  const relTag = parsedValue ? relativeDateTag(parsedValue.date) : null;
  const overdue =
    isDue && !!parsedValue && parsedValue.date < todayIsoDate();

  const hour12 = draftHour24 % 12 === 0 ? 12 : draftHour24 % 12;
  const isPm = draftHour24 >= 12;

  function adjustHour(delta: number) {
    setDraftHour24((prev) => (prev + delta + 24) % 24);
  }

  function adjustMinute(delta: number) {
    setDraftMinute((prev) => (prev + delta + 60) % 60);
  }

  function toggleMeridiem(targetPm: boolean) {
    setDraftHour24((prev) => {
      if (targetPm && prev < 12) return prev + 12;
      if (!targetPm && prev >= 12) return prev - 12;
      return prev;
    });
  }

  const quickPresets = useMemo(() => {
    const now = new Date();
    const baseToday = todayIsoDate(now);
    const tomorrow = addDaysIso(baseToday, 1);
    const nextWeek = addDaysIso(baseToday, 7);

    if (mode === "datetime") {
      const plusTwo = new Date(now.getTime() + 2 * 60 * 60 * 1000);
      return [
        {
          id: "now",
          label: "Now",
          date: baseToday,
          hour: now.getHours(),
          minute: now.getMinutes(),
        },
        {
          id: "plus2",
          label: "+2h",
          date: todayIsoDate(plusTwo),
          hour: plusTwo.getHours(),
          minute: plusTwo.getMinutes(),
        },
        {
          id: "today5",
          label: "Today 5 PM",
          date: baseToday,
          hour: 17,
          minute: 0,
        },
        {
          id: "tomorrow10",
          label: "Tomorrow 10 AM",
          date: tomorrow,
          hour: 10,
          minute: 0,
        },
      ];
    }

    return [
      { id: "today", label: "Today", date: baseToday },
      { id: "tomorrow", label: "Tomorrow", date: tomorrow },
      { id: "next-week", label: "Next week", date: nextWeek },
    ];
  }, [mode]);

  const sheetTitle = label ?? placeholder;
  const draftSummary = `${formatDateLabel(draftDate)}${mode === "datetime" ? ` · ${formatTime12h(draftHour24, draftMinute)}` : ""}`;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        disabled={disabled}
        onPress={openSheet}
        className={cn(
          compact
            ? "min-h-11 flex-row items-center justify-between gap-1.5 rounded-xl border bg-background px-2.5 py-1.5"
            : "min-h-12 flex-row items-center justify-between gap-2.5 rounded-xl border bg-background px-3 py-2",
          parsedValue
            ? overdue
              ? "border-destructive/40 bg-destructive/5"
              : "border-border"
            : "border-input",
          open && "border-primary",
          disabled && "opacity-50",
          "active:bg-accent/50",
          className,
        )}
      >
        <View
          className={cn(
            "min-w-0 flex-1 flex-row items-center",
            compact ? "gap-1.5" : "gap-2.5",
          )}
        >
          <View
            className={cn(
              compact
                ? "size-6 shrink-0 items-center justify-center rounded-lg"
                : "size-8 shrink-0 items-center justify-center rounded-lg",
              parsedValue
                ? overdue
                  ? "bg-destructive/12"
                  : "bg-primary/10"
                : "bg-muted/70",
            )}
          >
            <Icon
              as={mode === "datetime" ? Clock3 : CalendarDays}
              size={compact ? 13 : 15}
              className={
                parsedValue
                  ? overdue
                    ? "text-destructive"
                    : "text-primary"
                  : "text-muted-foreground"
              }
            />
          </View>
          <View className="min-w-0 flex-1">
            {parsedValue ? (
              <View className="flex-row flex-wrap items-center gap-1">
                <Text
                  numberOfLines={1}
                  className={cn(
                    compact ? "text-xs font-semibold" : "text-sm font-medium",
                    overdue ? "text-destructive" : "text-foreground",
                  )}
                >
                  {displayDateText}
                </Text>
                {displayTimeText ? (
                  <Text className="text-xs font-semibold text-primary">
                    {displayTimeText}
                  </Text>
                ) : null}
                {!compact && relTag ? (
                  <Badge
                    variant="secondary"
                    className="rounded-full bg-primary/10 px-2 py-0"
                  >
                    <Text className="text-micro font-semibold text-primary">
                      {relTag}
                    </Text>
                  </Badge>
                ) : null}
              </View>
            ) : (
              <Text
                numberOfLines={1}
                className={cn(
                  compact ? "text-xs" : "text-sm",
                  "text-muted-foreground",
                )}
              >
                {placeholder}
              </Text>
            )}
          </View>
        </View>

        {parsedValue && clearable && !disabled ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${accessibilityLabel}`}
            hitSlop={8}
            onPress={(event) => {
              event.stopPropagation?.();
              onChange("");
            }}
            className={cn(
              compact ? "size-6" : "size-7",
              "items-center justify-center rounded-full bg-muted/60 active:bg-muted",
            )}
          >
            <Icon
              as={X}
              size={compact ? 12 : 13}
              className="text-muted-foreground"
            />
          </Pressable>
        ) : (
          <Icon
            as={ChevronDown}
            size={compact ? 14 : 16}
            className="shrink-0 text-muted-foreground"
          />
        )}
      </Pressable>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent variant="sheet" className="gap-3">
          <View className="mx-auto mb-0.5 h-1.5 w-10 rounded-full bg-muted-foreground/30" />
          <DialogHeader className="gap-1 pr-8 text-left">
            <DialogTitle>{sheetTitle}</DialogTitle>
            <Text className="text-xs font-medium text-primary">
              {draftSummary}
            </Text>
          </DialogHeader>

          <Separator />

          <ScrollView
            style={{ maxHeight: Math.max(280, height * 0.64) }}
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-3.5 pb-1"
          >
            <View className="flex-row flex-wrap gap-2">
              {quickPresets.map((preset) => {
                const presetDisabled = isDateDisabled(
                  preset.date,
                  normalizedMin,
                  normalizedMax,
                );
                const selectedPreset =
                  draftDate === preset.date &&
                  (mode === "date" ||
                    ("hour" in preset &&
                      draftHour24 === preset.hour &&
                      draftMinute === preset.minute));
                return (
                  <Button
                    key={preset.id}
                    variant={selectedPreset ? "navy" : "outline"}
                    size="sm"
                    disabled={presetDisabled}
                    className="h-8 rounded-full px-3"
                    onPress={() =>
                      applyQuickPreset(
                        preset.date,
                        "hour" in preset ? preset.hour : undefined,
                        "minute" in preset ? preset.minute : undefined,
                      )
                    }
                  >
                    <Text
                      className={cn(
                        "text-xs font-medium",
                        selectedPreset ? "text-white" : "text-foreground",
                      )}
                    >
                      {preset.label}
                    </Text>
                  </Button>
                );
              })}
            </View>

            <View className="flex-row items-center justify-between rounded-2xl border border-border/80 bg-muted/35 px-2 py-1.5">
              <Button
                variant="ghost"
                size="icon"
                accessibilityLabel="Previous month"
                className="size-9 rounded-full"
                onPress={() => shiftMonth(-1)}
              >
                <Icon as={ChevronLeft} size={18} className="text-foreground" />
              </Button>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Select month and year"
                onPress={() => setShowMonthYearGrid((prev) => !prev)}
                className="flex-row items-center gap-1.5 rounded-full px-3 py-1.5 active:bg-accent"
              >
                <Text className="text-sm font-bold text-foreground">
                  {MONTHS_LONG[cursorMonth]} {cursorYear}
                </Text>
                <Icon
                  as={ChevronDown}
                  size={15}
                  className={cn(
                    "text-muted-foreground",
                    showMonthYearGrid && "rotate-180",
                  )}
                />
              </Pressable>

              <Button
                variant="ghost"
                size="icon"
                accessibilityLabel="Next month"
                className="size-9 rounded-full"
                onPress={() => shiftMonth(1)}
              >
                <Icon as={ChevronRight} size={18} className="text-foreground" />
              </Button>
            </View>

            {showMonthYearGrid ? (
              <View className="gap-3 rounded-2xl border border-border/80 bg-muted/20 p-3">
                <View className="flex-row items-center justify-between">
                  <Button
                    variant="outline"
                    size="icon"
                    accessibilityLabel="Previous year"
                    className="size-8 rounded-full"
                    onPress={() => setCursorYear((y) => y - 1)}
                  >
                    <Icon
                      as={ChevronLeft}
                      size={15}
                      className="text-foreground"
                    />
                  </Button>
                  <Text className="text-sm font-bold text-foreground">
                    {cursorYear}
                  </Text>
                  <Button
                    variant="outline"
                    size="icon"
                    accessibilityLabel="Next year"
                    className="size-8 rounded-full"
                    onPress={() => setCursorYear((y) => y + 1)}
                  >
                    <Icon
                      as={ChevronRight}
                      size={15}
                      className="text-foreground"
                    />
                  </Button>
                </View>

                <View className="flex-row flex-wrap gap-1.5">
                  {MONTHS_SHORT.map((monthName, idx) => {
                    const active = idx === cursorMonth;
                    return (
                      <Pressable
                        key={monthName}
                        accessibilityRole="button"
                        accessibilityLabel={`Month ${monthName}`}
                        onPress={() => {
                          setCursorMonth(idx);
                          setShowMonthYearGrid(false);
                        }}
                        className={cn(
                          "w-[23.5%] items-center justify-center rounded-xl py-2",
                          active
                            ? "bg-brand-navy"
                            : "border border-border/70 bg-background active:bg-accent",
                        )}
                      >
                        <Text
                          className={cn(
                            "text-xs font-semibold",
                            active ? "text-white" : "text-foreground",
                          )}
                        >
                          {monthName}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : (
              <View className="gap-1.5">
                <View className="flex-row">
                  {WEEKDAYS.map((dayName) => (
                    <View
                      key={dayName}
                      className="flex-1 items-center justify-center py-1"
                    >
                      <Text className="text-caption font-semibold uppercase tracking-wider text-muted-foreground">
                        {dayName}
                      </Text>
                    </View>
                  ))}
                </View>

                {[0, 1, 2, 3, 4, 5].map((rowIndex) => (
                  <View key={rowIndex} className="flex-row">
                    {cells
                      .slice(rowIndex * 7, rowIndex * 7 + 7)
                      .map((cell) => {
                        const selected = cell.iso === draftDate;
                        const isToday = cell.iso === today;
                        const disabledDay = isDateDisabled(
                          cell.iso,
                          normalizedMin,
                          normalizedMax,
                        );
                        const inRange =
                          !!rangeLow &&
                          !!rangeHigh &&
                          rangeLow !== rangeHigh &&
                          cell.iso > rangeLow &&
                          cell.iso < rangeHigh;
                        const isPairedEndpoint =
                          !selected &&
                          ((!!rangeStart && cell.iso === rangeStart) ||
                            (!!rangeEnd && cell.iso === rangeEnd));

                        return (
                          <Pressable
                            key={cell.iso}
                            accessibilityRole="button"
                            accessibilityLabel={`Select ${cell.iso}`}
                            accessibilityState={{ disabled: disabledDay }}
                            onPress={() => selectDraftDate(cell)}
                            className={cn(
                              "h-10 flex-1 items-center justify-center",
                              inRange && "bg-primary/10",
                              selected && "rounded-xl bg-brand-navy",
                              !selected &&
                                isPairedEndpoint &&
                                "rounded-xl border border-primary/50 bg-primary/12",
                              !selected &&
                                !isPairedEndpoint &&
                                isToday &&
                                "rounded-xl border border-border bg-muted/50",
                              !selected &&
                                !disabledDay &&
                                "rounded-xl active:bg-accent",
                              disabledDay && "opacity-25",
                            )}
                          >
                            <Text
                              className={cn(
                                "text-sm",
                                selected
                                  ? "font-bold text-white"
                                  : isPairedEndpoint
                                    ? "font-bold text-primary"
                                    : cell.inCurrentMonth
                                      ? "font-medium text-foreground"
                                      : "font-normal text-muted-foreground/45",
                              )}
                            >
                              {cell.day}
                            </Text>
                            {isToday && !selected ? (
                              <View className="mt-0.5 size-1 rounded-full bg-primary" />
                            ) : null}
                          </Pressable>
                        );
                      })}
                  </View>
                ))}
              </View>
            )}

            {normalizedMin || normalizedMax ? (
              <Text className="text-center text-caption text-muted-foreground">
                {normalizedMin && normalizedMax
                  ? `Available between ${formatDateLabel(normalizedMin, true)} and ${formatDateLabel(normalizedMax, true)}`
                  : normalizedMin
                    ? `On or after ${formatDateLabel(normalizedMin, true)}`
                    : `On or before ${formatDateLabel(normalizedMax!, true)}`}
              </Text>
            ) : null}

            {mode === "datetime" ? (
              <View className="gap-3 rounded-2xl border border-border/80 bg-muted/30 p-3">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <Icon as={Clock3} size={14} className="text-primary" />
                    <Text className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Time
                    </Text>
                  </View>
                  <Text className="text-xs font-semibold text-primary">
                    {formatTime12h(draftHour24, draftMinute)}
                  </Text>
                </View>

                <View className="flex-row items-center justify-between gap-2">
                  <View className="flex-1 flex-row items-center justify-between rounded-xl border border-border bg-background px-2 py-1.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      accessibilityLabel="Decrease hour"
                      className="size-8 rounded-lg"
                      onPress={() => adjustHour(-1)}
                    >
                      <Icon as={Minus} size={14} className="text-foreground" />
                    </Button>
                    <Text className="text-base font-bold text-foreground">
                      {pad2(hour12)}
                    </Text>
                    <Button
                      variant="ghost"
                      size="icon"
                      accessibilityLabel="Increase hour"
                      className="size-8 rounded-lg"
                      onPress={() => adjustHour(1)}
                    >
                      <Icon as={Plus} size={14} className="text-foreground" />
                    </Button>
                  </View>

                  <Text className="text-base font-bold text-muted-foreground">
                    :
                  </Text>

                  <View className="flex-1 flex-row items-center justify-between rounded-xl border border-border bg-background px-2 py-1.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      accessibilityLabel="Decrease minute"
                      className="size-8 rounded-lg"
                      onPress={() => adjustMinute(-5)}
                    >
                      <Icon as={Minus} size={14} className="text-foreground" />
                    </Button>
                    <Text className="text-base font-bold text-foreground">
                      {pad2(draftMinute)}
                    </Text>
                    <Button
                      variant="ghost"
                      size="icon"
                      accessibilityLabel="Increase minute"
                      className="size-8 rounded-lg"
                      onPress={() => adjustMinute(5)}
                    >
                      <Icon as={Plus} size={14} className="text-foreground" />
                    </Button>
                  </View>

                  <View className="flex-row rounded-xl border border-border bg-background p-1">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="AM"
                      onPress={() => toggleMeridiem(false)}
                      className={cn(
                        "rounded-lg px-2.5 py-1.5",
                        !isPm && "bg-brand-navy",
                      )}
                    >
                      <Text
                        className={cn(
                          "text-xs font-bold",
                          !isPm ? "text-white" : "text-muted-foreground",
                        )}
                      >
                        AM
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="PM"
                      onPress={() => toggleMeridiem(true)}
                      className={cn(
                        "rounded-lg px-2.5 py-1.5",
                        isPm && "bg-brand-navy",
                      )}
                    >
                      <Text
                        className={cn(
                          "text-xs font-bold",
                          isPm ? "text-white" : "text-muted-foreground",
                        )}
                      >
                        PM
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View className="flex-row gap-2">
                  {MINUTE_PRESETS.map((presetMin) => {
                    const activeMin = draftMinute === presetMin;
                    return (
                      <Button
                        key={presetMin}
                        variant={activeMin ? "secondary" : "outline"}
                        size="sm"
                        className={cn(
                          "h-8 flex-1 rounded-full",
                          activeMin && "border-primary/40 bg-primary/10",
                        )}
                        onPress={() => setDraftMinute(presetMin)}
                      >
                        <Text
                          className={cn(
                            "text-xs",
                            activeMin
                              ? "font-semibold text-primary"
                              : "text-muted-foreground",
                          )}
                        >
                          :{pad2(presetMin)}
                        </Text>
                      </Button>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </ScrollView>

          <SafeAreaView edges={["bottom"]}>
            <View className="flex-row gap-3 border-t border-border/60 pt-3">
              {clearable ? (
                <Button
                  variant="outline"
                  className="flex-1 rounded-xl"
                  onPress={clearValue}
                >
                  <Text>Clear</Text>
                </Button>
              ) : null}
              <Button
                variant="navy"
                accessibilityLabel="Confirm date"
                className="flex-1 rounded-xl"
                onPress={confirmSelection}
              >
                <Text>{mode === "datetime" ? "Set date & time" : "Set date"}</Text>
              </Button>
            </View>
          </SafeAreaView>
        </DialogContent>
      </Dialog>
    </>
  );
}
