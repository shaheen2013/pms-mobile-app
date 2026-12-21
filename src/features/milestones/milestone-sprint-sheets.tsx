import { type ComponentRef, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { Button } from "@/components/ui/button";
import {
  addDaysIso,
  DateTimePickerField,
  todayIsoDate,
} from "@/components/ui/date-time-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SheetScrollView,
  useDialogSheetMetrics,
  useSheetScroll,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import type { MilestoneInput, SprintInput } from "@/lib/api/milestones";
import { cn } from "@/lib/utils";

const MILESTONE_STATUS_OPTIONS = [
  {
    value: "planned",
    label: "Planned",
    dot: "bg-muted-foreground",
    idleClass: "border-border/80 bg-secondary/60",
    idleText: "text-muted-foreground",
    activeClass: "border-foreground bg-foreground",
  },
  {
    value: "in_progress",
    label: "In Progress",
    dot: "bg-primary",
    idleClass: "border-pastel-info-border bg-pastel-info/70",
    idleText: "text-primary",
    activeClass: "border-primary bg-primary",
  },
  {
    value: "in_review",
    label: "In Review",
    dot: "bg-planning",
    idleClass: "border-pastel-planning-border bg-pastel-planning/70",
    idleText: "text-planning",
    activeClass: "border-planning bg-planning",
  },
  {
    value: "completed",
    label: "Completed",
    dot: "bg-success",
    idleClass: "border-success/30 bg-pastel-success/75",
    idleText: "text-success",
    activeClass: "border-success bg-success",
  },
  {
    value: "on_hold",
    label: "On Hold",
    dot: "bg-warning",
    idleClass: "border-warning/35 bg-pastel-warning/75",
    idleText: "text-warning",
    activeClass: "border-warning bg-warning",
  },
  {
    value: "cancelled",
    label: "Cancelled",
    dot: "bg-destructive",
    idleClass: "border-destructive/30 bg-destructive/8",
    idleText: "text-destructive",
    activeClass: "border-destructive bg-destructive",
  },
] as const;

const SPRINT_STATUS_OPTIONS = [
  {
    value: "planning",
    label: "Planning",
    dot: "bg-muted-foreground",
    idleClass: "border-border/80 bg-secondary/60",
    idleText: "text-muted-foreground",
    activeClass: "border-foreground bg-foreground",
  },
  {
    value: "planned",
    label: "Planned",
    dot: "bg-primary",
    idleClass: "border-pastel-info-border bg-pastel-info/70",
    idleText: "text-primary",
    activeClass: "border-primary bg-primary",
  },
  {
    value: "in_progress",
    label: "In Progress",
    dot: "bg-warning",
    idleClass: "border-warning/35 bg-pastel-warning/75",
    idleText: "text-warning",
    activeClass: "border-warning bg-warning",
  },
  {
    value: "done",
    label: "Done",
    dot: "bg-success",
    idleClass: "border-success/30 bg-pastel-success/75",
    idleText: "text-success",
    activeClass: "border-success bg-success",
  },
  {
    value: "paused",
    label: "Paused",
    dot: "bg-muted-foreground",
    idleClass: "border-border/80 bg-secondary/60",
    idleText: "text-muted-foreground",
    activeClass: "border-foreground bg-foreground",
  },
  {
    value: "cancelled",
    label: "Cancelled",
    dot: "bg-destructive",
    idleClass: "border-destructive/30 bg-destructive/8",
    idleText: "text-destructive",
    activeClass: "border-destructive bg-destructive",
  },
] as const;

const PRIORITY_OPTIONS = [
  {
    value: "urgent",
    label: "Urgent",
    dot: "bg-destructive",
    idleClass: "border-destructive/30 bg-destructive/8",
    idleText: "text-destructive",
    activeClass: "border-destructive bg-destructive",
  },
  {
    value: "high",
    label: "High",
    dot: "bg-warning",
    idleClass: "border-warning/35 bg-pastel-warning/75",
    idleText: "text-warning",
    activeClass: "border-warning bg-warning",
  },
  {
    value: "normal",
    label: "Normal",
    dot: "bg-primary",
    idleClass: "border-pastel-info-border bg-pastel-info/75",
    idleText: "text-primary",
    activeClass: "border-primary bg-primary",
  },
  {
    value: "low",
    label: "Low",
    dot: "bg-success",
    idleClass: "border-success/30 bg-pastel-success/75",
    idleText: "text-success",
    activeClass: "border-success bg-success",
  },
] as const;

const HOUR_PRESETS = [8, 16, 40, 80] as const;

function parseHoursToMinutes(raw: string): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 60);
}

function minutesStringToHours(raw?: string | number | null): string {
  if (raw == null || raw === "") return "";
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return "";
  // Backend stores minutes in estimated_hours for milestones/sprints.
  const hours = Math.round((num / 60) * 10) / 10;
  return String(hours);
}

export interface MilestoneFormSeed {
  id: number;
  name: string;
  description?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  estimated_hours?: string | number | null;
  status?: string | null;
  is_active?: boolean;
  order?: number;
}

export function MilestoneFormSheet(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: MilestoneFormSeed | null;
  nextOrder: number;
  pending: boolean;
  error?: unknown;
  onSubmit: (input: MilestoneInput) => void;
}) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open ? (
        <MilestoneFormSheetBody
          key={props.initial ? `edit-${props.initial.id}` : "new"}
          {...props}
        />
      ) : null}
    </Dialog>
  );
}

function MilestoneFormSheetBody({
  onOpenChange,
  initial,
  nextOrder,
  pending,
  error,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: MilestoneFormSeed | null;
  nextOrder: number;
  pending: boolean;
  error?: unknown;
  onSubmit: (input: MilestoneInput) => void;
}) {
  const { isKeyboardVisible } = useDialogSheetMetrics();
  const defaultToday = todayIsoDate();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [startDate, setStartDate] = useState(
    initial ? (initial.start_date ?? "") : defaultToday,
  );
  const [endDate, setEndDate] = useState(
    initial ? (initial.end_date ?? "") : addDaysIso(defaultToday, 14),
  );
  const [hours, setHours] = useState(
    initial ? minutesStringToHours(initial.estimated_hours) : "40",
  );
  const [status, setStatus] = useState(initial?.status || "planned");
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSave() {
    const trimmed = name.trim();
    if (!trimmed) {
      setLocalError("Enter a milestone name.");
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setLocalError("End date must be on or after the start date.");
      return;
    }
    setLocalError(null);
    onSubmit({
      name: trimmed,
      description: description.trim(),
      start_date: startDate || null,
      end_date: endDate || null,
      is_active: status !== "done" && status !== "paused",
      order: initial?.order ?? nextOrder,
      estimated_hours: parseHoursToMinutes(hours),
      status,
    });
  }

  return (
    <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
      <View className="mx-auto h-1 w-10 rounded-full bg-border" />
      <DialogHeader className="pr-10 text-left">
        <DialogTitle className="text-lg font-bold">
          {initial ? "Edit Milestone" : "New Milestone"}
        </DialogTitle>
        {!isKeyboardVisible ? (
          <DialogDescription>
            {initial
              ? "Update timeline, target hours, and status."
              : "Group related sprints and deliverables into a milestone."}
          </DialogDescription>
        ) : null}
      </DialogHeader>

      <SheetScrollView contentContainerClassName="gap-3 pb-3">
        <MilestoneFormFields
          error={error}
          localError={localError}
          name={name}
          setName={setName}
          description={description}
          setDescription={setDescription}
          status={status}
          setStatus={setStatus}
          startDate={startDate}
          setStartDate={setStartDate}
          endDate={endDate}
          setEndDate={setEndDate}
          hours={hours}
          setHours={setHours}
          onSubmit={handleSave}
        />
      </SheetScrollView>

      <View className="flex-row gap-2 border-t border-border/40 pt-2.5">
        <Button
          variant="outline"
          className="flex-1 rounded-xl"
          onPress={() => onOpenChange(false)}
        >
          <Text>Cancel</Text>
        </Button>
        <Button
          variant="navy"
          className="flex-1 rounded-xl"
          disabled={pending}
          onPress={handleSave}
        >
          <Text className="text-white">
            {pending
              ? "Saving..."
              : initial
                ? "Save changes"
                : "Create Milestone"}
          </Text>
        </Button>
      </View>
    </DialogContent>
  );
}

function MilestoneFormFields({
  error,
  localError,
  name,
  setName,
  description,
  setDescription,
  status,
  setStatus,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  hours,
  setHours,
  onSubmit,
}: {
  error?: unknown;
  localError: string | null;
  name: string;
  setName: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  status: string;
  setStatus: (v: string) => void;
  startDate: string;
  setStartDate: (v: string) => void;
  endDate: string;
  setEndDate: (v: string) => void;
  hours: string;
  setHours: (v: string) => void;
  onSubmit: () => void;
}) {
  const { onInputFocus } = useSheetScroll();
  const descriptionRef = useRef<ComponentRef<typeof TextInput>>(null);

  return (
    <>
      <ApiFeedback error={error} />
      {localError ? (
        <Text className="text-xs font-medium text-destructive">
          {localError}
        </Text>
      ) : null}

      <View className="gap-1.5">
        <Text className="text-xs font-semibold text-muted-foreground">
          Milestone name
        </Text>
        <Input
          accessibilityLabel="Milestone name"
          placeholder="e.g. Phase 1 — Core Launch"
          value={name}
          onChangeText={setName}
          onFocus={onInputFocus}
          returnKeyType="next"
          onSubmitEditing={() => descriptionRef.current?.focus()}
          className="h-11 rounded-xl"
        />
      </View>

      <View className="gap-1.5">
        <Text className="text-xs font-semibold text-muted-foreground">
          Description
        </Text>
        <Input
          ref={descriptionRef}
          accessibilityLabel="Milestone description"
          placeholder="Key goals and deliverables (optional)"
          multiline
          value={description}
          onChangeText={setDescription}
          onFocus={onInputFocus}
          className="min-h-14 rounded-xl py-2.5"
        />
      </View>

      <View className="gap-1.5">
        <Text className="text-xs font-semibold text-muted-foreground">
          Status
        </Text>
        <View className="flex-row flex-wrap gap-1.5">
          {MILESTONE_STATUS_OPTIONS.map((opt) => {
            const active = status === opt.value;
            return (
              <Pressable
                key={opt.value}
                accessibilityRole="button"
                onPress={() => setStatus(opt.value)}
                className={cn(
                  "flex-row items-center gap-1.5 rounded-full border px-3 py-1.5",
                  active ? opt.activeClass : opt.idleClass,
                )}
              >
                <View
                  className={cn(
                    "size-2 rounded-full",
                    active ? "bg-white" : opt.dot,
                  )}
                />
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    active ? "text-white" : opt.idleText,
                  )}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="flex-row gap-2.5">
        <View className="flex-1">
          <DateTimePickerField
            label="Start date"
            accessibilityLabel="Milestone start date"
            value={startDate}
            onChange={setStartDate}
            rangeStart={startDate}
            rangeEnd={endDate}
            compact
          />
        </View>
        <View className="flex-1">
          <DateTimePickerField
            label="Due date"
            accessibilityLabel="Milestone due date"
            value={endDate}
            onChange={setEndDate}
            minDate={startDate || undefined}
            rangeStart={startDate}
            rangeEnd={endDate}
            isDue
            compact
          />
        </View>
      </View>

      <View className="gap-1.5">
        <Text className="text-xs font-semibold text-muted-foreground">
          Estimated hours
        </Text>
        <View className="flex-row items-center gap-2">
          <Input
            accessibilityLabel="Estimated hours"
            placeholder="40"
            keyboardType="numeric"
            returnKeyType="done"
            value={hours}
            onChangeText={setHours}
            onFocus={onInputFocus}
            onSubmitEditing={onSubmit}
            className="h-10 w-24 rounded-xl"
          />
          <View className="flex-1 flex-row flex-wrap gap-1.5">
            {HOUR_PRESETS.map((preset) => (
              <Pressable
                key={preset}
                accessibilityRole="button"
                onPress={() => setHours(String(preset))}
                className={cn(
                  "rounded-full border px-2.5 py-1",
                  hours === String(preset)
                    ? "border-primary bg-pastel-info"
                    : "border-border/70 bg-secondary/40",
                )}
              >
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    hours === String(preset)
                      ? "text-primary"
                      : "text-muted-foreground",
                  )}
                >
                  {preset}h
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </>
  );
}

export interface SprintFormSeed {
  id: number;
  name: string;
  start_date?: string | null;
  end_date?: string | null;
  estimated_hours?: string | number | null;
  status?: string | null;
  priority?: "urgent" | "high" | "normal" | "low" | null;
  is_active?: boolean;
  order?: number;
}

export function SprintFormSheet(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  milestoneId: number;
  initial?: SprintFormSeed | null;
  nextOrder: number;
  pending: boolean;
  error?: unknown;
  onSubmit: (input: SprintInput) => void;
}) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open ? (
        <SprintFormSheetBody
          key={props.initial ? `edit-${props.initial.id}` : "new"}
          {...props}
        />
      ) : null}
    </Dialog>
  );
}

function SprintFormSheetBody({
  onOpenChange,
  projectId,
  milestoneId,
  initial,
  nextOrder,
  pending,
  error,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  milestoneId: number;
  initial?: SprintFormSeed | null;
  nextOrder: number;
  pending: boolean;
  error?: unknown;
  onSubmit: (input: SprintInput) => void;
}) {
  const { isKeyboardVisible } = useDialogSheetMetrics();
  const defaultToday = todayIsoDate();
  const [name, setName] = useState(initial?.name ?? "");
  const [startDate, setStartDate] = useState(
    initial?.start_date ?? defaultToday,
  );
  const [endDate, setEndDate] = useState(
    initial?.end_date ?? addDaysIso(defaultToday, 7),
  );
  const [hours, setHours] = useState(
    initial ? minutesStringToHours(initial.estimated_hours) : "16",
  );
  const [status, setStatus] = useState(initial?.status || "in_progress");
  const [priority, setPriority] = useState<"urgent" | "high" | "normal" | "low">(
    initial?.priority ?? "normal",
  );
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSave() {
    const trimmed = name.trim();
    if (!trimmed) {
      setLocalError("Enter a sprint name.");
      return;
    }
    if (!startDate || !endDate) {
      setLocalError("Select both start and end dates.");
      return;
    }
    if (endDate < startDate) {
      setLocalError("End date must be on or after the start date.");
      return;
    }
    setLocalError(null);
    onSubmit({
      project: projectId,
      milestone: milestoneId,
      name: trimmed,
      start_date: startDate,
      end_date: endDate,
      is_active: status !== "done" && status !== "paused",
      order: initial?.order ?? nextOrder,
      estimated_hours: parseHoursToMinutes(hours),
      status,
      priority,
    });
  }

  return (
    <DialogContent variant="sheet" className="gap-3 px-5 pt-3">
      <View className="mx-auto h-1 w-10 rounded-full bg-border" />
      <DialogHeader className="pr-10 text-left">
        <DialogTitle className="text-lg font-bold">
          {initial ? "Edit Sprint" : "New Sprint"}
        </DialogTitle>
        {!isKeyboardVisible ? (
          <DialogDescription>
            {initial
              ? "Update sprint dates, priority, or status."
              : "Add a focused sprint or feature track under this milestone."}
          </DialogDescription>
        ) : null}
      </DialogHeader>

      <SheetScrollView contentContainerClassName="gap-3 pb-3">
        <SprintFormFields
          error={error}
          localError={localError}
          name={name}
          setName={setName}
          priority={priority}
          setPriority={setPriority}
          status={status}
          setStatus={setStatus}
          startDate={startDate}
          setStartDate={setStartDate}
          endDate={endDate}
          setEndDate={setEndDate}
          hours={hours}
          setHours={setHours}
          onSubmit={handleSave}
        />
      </SheetScrollView>

      <View className="flex-row gap-2 border-t border-border/40 pt-2.5">
        <Button
          variant="outline"
          className="flex-1 rounded-xl"
          onPress={() => onOpenChange(false)}
        >
          <Text>Cancel</Text>
        </Button>
        <Button
          variant="navy"
          className="flex-1 rounded-xl"
          disabled={pending}
          onPress={handleSave}
        >
          <Text className="text-white">
            {pending
              ? "Saving..."
              : initial
                ? "Save changes"
                : "Create Sprint"}
          </Text>
        </Button>
      </View>
    </DialogContent>
  );
}

function SprintFormFields({
  error,
  localError,
  name,
  setName,
  priority,
  setPriority,
  status,
  setStatus,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  hours,
  setHours,
  onSubmit,
}: {
  error?: unknown;
  localError: string | null;
  name: string;
  setName: (v: string) => void;
  priority: "urgent" | "high" | "normal" | "low";
  setPriority: (v: "urgent" | "high" | "normal" | "low") => void;
  status: string;
  setStatus: (v: string) => void;
  startDate: string;
  setStartDate: (v: string) => void;
  endDate: string;
  setEndDate: (v: string) => void;
  hours: string;
  setHours: (v: string) => void;
  onSubmit: () => void;
}) {
  const { onInputFocus } = useSheetScroll();

  return (
    <>
      <ApiFeedback error={error} />
      {localError ? (
        <Text className="text-xs font-medium text-destructive">
          {localError}
        </Text>
      ) : null}

      <View className="gap-1.5">
        <Text className="text-xs font-semibold text-muted-foreground">
          Sprint / Feature name
        </Text>
        <Input
          accessibilityLabel="Sprint name"
          placeholder="e.g. Sprint 1 — Authentication"
          value={name}
          onChangeText={setName}
          onFocus={onInputFocus}
          returnKeyType="next"
          className="h-11 rounded-xl"
        />
      </View>

      <View className="gap-1.5">
        <Text className="text-xs font-semibold text-muted-foreground">
          Priority
        </Text>
        <View className="flex-row gap-1.5">
          {PRIORITY_OPTIONS.map((opt) => {
            const active = priority === opt.value;
            return (
              <Pressable
                key={opt.value}
                accessibilityRole="button"
                onPress={() => setPriority(opt.value)}
                className={cn(
                  "flex-1 flex-row items-center justify-center gap-1 rounded-xl border py-2",
                  active ? opt.activeClass : opt.idleClass,
                )}
              >
                <View
                  className={cn(
                    "size-2 rounded-full",
                    active ? "bg-white" : opt.dot,
                  )}
                />
                <Text
                  numberOfLines={1}
                  className={cn(
                    "text-xs font-semibold",
                    active ? "text-white" : opt.idleText,
                  )}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="gap-1.5">
        <Text className="text-xs font-semibold text-muted-foreground">
          Status
        </Text>
        <View className="flex-row flex-wrap gap-1.5">
          {SPRINT_STATUS_OPTIONS.map((opt) => {
            const active = status === opt.value;
            return (
              <Pressable
                key={opt.value}
                accessibilityRole="button"
                onPress={() => setStatus(opt.value)}
                className={cn(
                  "flex-row items-center gap-1.5 rounded-full border px-3 py-1.5",
                  active ? opt.activeClass : opt.idleClass,
                )}
              >
                <View
                  className={cn(
                    "size-2 rounded-full",
                    active ? "bg-white" : opt.dot,
                  )}
                />
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    active ? "text-white" : opt.idleText,
                  )}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="flex-row gap-2.5">
        <View className="flex-1">
          <DateTimePickerField
            label="Start date"
            accessibilityLabel="Sprint start date"
            value={startDate}
            onChange={setStartDate}
            rangeStart={startDate}
            rangeEnd={endDate}
            clearable={false}
            compact
          />
        </View>
        <View className="flex-1">
          <DateTimePickerField
            label="End date"
            accessibilityLabel="Sprint end date"
            value={endDate}
            onChange={setEndDate}
            minDate={startDate || undefined}
            rangeStart={startDate}
            rangeEnd={endDate}
            isDue
            clearable={false}
            compact
          />
        </View>
      </View>

      <View className="gap-1.5">
        <Text className="text-xs font-semibold text-muted-foreground">
          Estimated hours
        </Text>
        <View className="flex-row items-center gap-2">
          <Input
            accessibilityLabel="Sprint estimated hours"
            placeholder="16"
            keyboardType="numeric"
            returnKeyType="done"
            value={hours}
            onChangeText={setHours}
            onFocus={onInputFocus}
            onSubmitEditing={onSubmit}
            className="h-10 w-24 rounded-xl"
          />
          <View className="flex-1 flex-row flex-wrap gap-1.5">
            {HOUR_PRESETS.map((preset) => (
              <Pressable
                key={preset}
                accessibilityRole="button"
                onPress={() => setHours(String(preset))}
                className={cn(
                  "rounded-full border px-2.5 py-1",
                  hours === String(preset)
                    ? "border-primary bg-pastel-info"
                    : "border-border/70 bg-secondary/40",
                )}
              >
                <Text
                  className={cn(
                    "text-xs font-semibold",
                    hours === String(preset)
                      ? "text-primary"
                      : "text-muted-foreground",
                  )}
                >
                  {preset}h
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </>
  );
}
