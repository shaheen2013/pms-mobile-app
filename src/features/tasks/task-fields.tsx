import { ApiError } from "@/lib/api/client";
import { messageText } from "@/lib/api/communication";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import { AssigneePicker } from "@/components/ui/assignee-picker";
import { Button } from "@/components/ui/button";
import { DateTimePickerField } from "@/components/ui/date-time-picker";
import { DescriptionEditor } from "@/components/ui/description-editor";
import { SheetScrollView } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PriorityPicker } from "@/components/ui/semantic-pills";
import { Text } from "@/components/ui/text";
import { useCurrentEmployee } from "@/lib/api/hooks/use-business-units";
import {
  useProjectMembers,
  type ProjectMember,
} from "@/lib/api/hooks/use-permissions";
import type {
  BusinessUnitEmployeeProfile,
  SprintTask,
  SprintTaskInput,
  TaskPriority,
} from "@/lib/api/types";
import {
  buildEditedDescription,
  extractRichTextMedia,
  type RichMediaBlockItem,
} from "@/lib/rich-text";

const INLINE_ERROR_KEYS = new Set([
  "title",
  "description",
  "priority",
  "start_date",
  "due_date",
  "assignees",
  "status",
  "non_field_errors",
]);

function normalizeIsoDate(raw?: string | null): string {
  if (!raw) return "";
  const candidate = raw.trim().slice(0, 10);
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(candidate) &&
    !Number.isNaN(Date.parse(candidate)) &&
    new Date(candidate).toISOString().slice(0, 10) === candidate
  ) {
    return candidate;
  }
  return "";
}

function isValidIsoDateOrEmpty(value: string): boolean {
  return !value || normalizeIsoDate(value) === value;
}

export function validTaskDates(
  start: string,
  due: string,
  minDate?: string,
  maxDate?: string,
): string | null {
  if (!isValidIsoDateOrEmpty(start) || !isValidIsoDateOrEmpty(due)) {
    return "Use a valid date in YYYY-MM-DD format.";
  }
  if (start && due && due < start) {
    return "Due date must be on or after the start date.";
  }
  const min = normalizeIsoDate(minDate);
  const max = normalizeIsoDate(maxDate);
  const boundsValid = !(min && max && min > max);
  if (boundsValid) {
    if ((start && min && start < min) || (due && min && due < min)) {
      return `Dates must be on or after ${min}.`;
    }
    if ((start && max && start > max) || (due && max && due > max)) {
      return `Dates must be on or before ${max}.`;
    }
  }
  return null;
}

function resolveMeIdentity(profile: BusinessUnitEmployeeProfile | undefined): {
  id?: number;
  email?: string;
} {
  if (!profile || Array.isArray(profile)) return {};
  const userObj =
    profile.user && typeof profile.user === "object"
      ? (profile.user as { id?: unknown; email?: unknown })
      : undefined;
  const id =
    typeof profile.id === "number"
      ? profile.id
      : typeof userObj?.id === "number"
        ? userObj.id
        : undefined;
  const rawEmail =
    typeof profile.email === "string" && profile.email.trim()
      ? profile.email
      : typeof userObj?.email === "string" && userObj.email.trim()
        ? userObj.email
        : undefined;
  return {
    id,
    email: rawEmail?.trim().toLowerCase(),
  };
}

function isProjectMemberMe(
  member: ProjectMember,
  me: { id?: number; email?: string },
): boolean {
  const memberEmail = member.unit_member.member.email?.trim().toLowerCase();
  if (me.email && memberEmail) {
    return memberEmail === me.email;
  }
  return me.id !== undefined && member.unit_member.member.id === me.id;
}

export function TaskFields({
  task,
  unitId,
  projectId,
  pending,
  error,
  embedded = false,
  defaultAssignSelf = false,
  minDate,
  maxDate,
  onAssigneesLoadingChange,
  onSubmitReady,
  onSave,
}: {
  task?: SprintTask;
  unitId: number;
  projectId: number;
  pending: boolean;
  error?: unknown;
  embedded?: boolean;
  defaultAssignSelf?: boolean;
  minDate?: string;
  maxDate?: string;
  onAssigneesLoadingChange?: (loading: boolean) => void;
  onSubmitReady?: (submit: () => void) => void;
  onSave: (input: Partial<SprintTaskInput>) => void;
}) {
  const members = useProjectMembers(unitId, projectId);
  const me = useCurrentEmployee();
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(
    messageText(task?.description ?? ""),
  );
  const [descriptionMedia, setDescriptionMedia] = useState<
    RichMediaBlockItem[]
  >(() => extractRichTextMedia(task?.description));
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? "normal",
  );
  const [start, setStart] = useState(task?.start_date ?? "");
  const [due, setDue] = useState(task?.due_date ?? "");
  const [assigneesProjectId, setAssigneesProjectId] = useState(projectId);
  const [selectedAssignees, setSelectedAssignees] = useState<number[] | null>(
    task ? task.assignees.map((p) => p.project_member_id) : null,
  );
  const [validation, setValidation] = useState<string>();

  if (assigneesProjectId !== projectId) {
    setAssigneesProjectId(projectId);
    if (!task) setSelectedAssignees(null);
  }

  const assigneesLoading = Boolean(
    defaultAssignSelf && !task && (members.isLoading || me.isLoading),
  );
  useEffect(() => {
    onAssigneesLoadingChange?.(assigneesLoading);
  }, [assigneesLoading, onAssigneesLoadingChange]);

  const meIdentity = useMemo(() => resolveMeIdentity(me.data), [me.data]);
  const selfMemberId = useMemo(
    () =>
      defaultAssignSelf && !task && (meIdentity.email || meIdentity.id !== undefined)
        ? members.data?.find((member) => isProjectMemberMe(member, meIdentity))
            ?.id
        : undefined,
    [defaultAssignSelf, meIdentity, members.data, task],
  );
  const assignees = useMemo(
    () =>
      selectedAssignees ?? (selfMemberId !== undefined ? [selfMemberId] : []),
    [selectedAssignees, selfMemberId],
  );

  const normalizedMin = normalizeIsoDate(minDate);
  const normalizedMax = normalizeIsoDate(maxDate);
  const validBounds = !(
    normalizedMin &&
    normalizedMax &&
    normalizedMin > normalizedMax
  );
  const effectiveMin = validBounds ? normalizedMin : "";
  const effectiveMax = validBounds ? normalizedMax : "";
  const startMaxDate =
    due && effectiveMax
      ? due < effectiveMax
        ? due
        : effectiveMax
      : due || effectiveMax || undefined;
  const dueMinDate =
    start && effectiveMin
      ? start > effectiveMin
        ? start
        : effectiveMin
      : start || effectiveMin || undefined;

  const submit = useCallback(() => {
    const problem = !title.trim()
      ? "Enter a task title."
      : validTaskDates(start, due, effectiveMin, effectiveMax);
    if (problem) {
      setValidation(problem);
      return;
    }
    setValidation(undefined);
    onSave({
      title: title.trim(),
      description: buildEditedDescription(
        description,
        descriptionMedia,
        task?.description,
      ),
      priority,
      start_date: start || null,
      due_date: due || null,
      assignees,
    });
  }, [
    assignees,
    description,
    descriptionMedia,
    due,
    effectiveMax,
    effectiveMin,
    onSave,
    priority,
    start,
    task,
    title,
  ]);

  const submitRef = useRef(submit);
  const submitLatest = useCallback(() => submitRef.current(), []);

  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  useEffect(() => {
    onSubmitReady?.(submitLatest);
  }, [onSubmitReady, submitLatest]);

  const fieldErrors = error instanceof ApiError ? error.fieldErrors : null;
  const hasOnlyInlineErrors = Boolean(
    fieldErrors &&
      Object.keys(fieldErrors).length > 0 &&
      Object.keys(fieldErrors).every((key) => INLINE_ERROR_KEYS.has(key)),
  );
  const selfAssignNotice =
    defaultAssignSelf &&
    !task &&
    !members.isLoading &&
    !me.isLoading &&
    !members.error &&
    !me.error
      ? selfMemberId === undefined && assignees.length === 0
        ? "You are not a member of this product, so this task won't appear in My Work unless assigned to you."
        : selfMemberId !== undefined && !assignees.includes(selfMemberId)
          ? "Since you are not assigned, this task won't appear in My Work."
          : null
      : null;

  const fields = (
    <>
      <Input
        accessibilityLabel="Task title"
        placeholder="Task title"
        value={title}
        maxLength={255}
        onChangeText={setTitle}
      />
      {fieldErrors?.title ? (
        <Text className="text-xs text-destructive">
          {fieldErrors.title.join(" ")}
        </Text>
      ) : null}
      <DescriptionEditor
        accessibilityLabel="Task description"
        placeholder="Description"
        value={description}
        onChangeText={setDescription}
        media={descriptionMedia}
        onChangeMedia={setDescriptionMedia}
        disabled={pending}
      />
      {fieldErrors?.description ? (
        <Text className="text-xs text-destructive">
          {fieldErrors.description.join(" ")}
        </Text>
      ) : null}
      <Label>Priority</Label>
      <PriorityPicker
        value={priority}
        onChange={setPriority}
        options={["urgent", "high", "normal", "low"]}
      />
      {fieldErrors?.priority ? (
        <Text className="text-xs text-destructive">
          {fieldErrors.priority.join(" ")}
        </Text>
      ) : null}
      <Label>Dates</Label>
      <View className="flex-row gap-2.5">
        <View className="min-w-0 flex-1 gap-1">
          <Text className="text-micro font-medium text-muted-foreground">
            Start date
          </Text>
          <DateTimePickerField
            compact
            label="Start date"
            placeholder="Start date"
            accessibilityLabel="Start date"
            value={start}
            onChange={setStart}
            minDate={effectiveMin || undefined}
            maxDate={startMaxDate}
            rangeStart={start}
            rangeEnd={due}
          />
          {fieldErrors?.start_date ? (
            <Text className="text-xs text-destructive">
              {fieldErrors.start_date.join(" ")}
            </Text>
          ) : null}
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <Text className="text-micro font-medium text-muted-foreground">
            Due date
          </Text>
          <DateTimePickerField
            compact
            label="Due date"
            placeholder="Due date"
            accessibilityLabel="Due date"
            value={due}
            onChange={setDue}
            minDate={dueMinDate}
            maxDate={effectiveMax || undefined}
            rangeStart={start}
            rangeEnd={due}
            isDue
          />
          {fieldErrors?.due_date ? (
            <Text className="text-xs text-destructive">
              {fieldErrors.due_date.join(" ")}
            </Text>
          ) : null}
        </View>
      </View>
      <ApiFeedback
        error={members.error ?? (defaultAssignSelf && !task ? me.error : undefined)}
        loading={assigneesLoading || members.isLoading}
        onRetry={
          members.error || (defaultAssignSelf && !task && me.error)
            ? () => {
                if (members.error) void members.refetch();
                if (defaultAssignSelf && !task && me.error) void me.refetch();
              }
            : undefined
        }
      />
      <AssigneePicker
        people={
          members.data?.map((member) => ({
            id: member.id,
            name: member.unit_member.member.full_name,
            email: member.unit_member.member.email,
            image: member.unit_member.member.image,
            isMe: isProjectMemberMe(member, meIdentity),
          })) ?? []
        }
        meEmail={meIdentity.email}
        value={assignees}
        onChange={setSelectedAssignees}
        emptyText="No members in this product yet."
      />
      {fieldErrors?.assignees ? (
        <Text className="text-xs text-destructive">
          {fieldErrors.assignees.join(" ")}
        </Text>
      ) : null}
      {selfAssignNotice ? (
        <Text className="text-xs leading-5 text-warning">
          {selfAssignNotice}
        </Text>
      ) : null}
      {fieldErrors?.status ? (
        <Text className="text-xs text-destructive">
          {fieldErrors.status.join(" ")}
        </Text>
      ) : null}
      {fieldErrors?.non_field_errors ? (
        <Text className="text-xs text-destructive">
          {fieldErrors.non_field_errors.join(" ")}
        </Text>
      ) : null}
      <ApiFeedback
        error={
          validation
            ? new Error(validation)
            : hasOnlyInlineErrors
              ? undefined
              : error
        }
      />
    </>
  );
  if (embedded) return fields;

  const submitButton = (
    <Button
      variant="navy"
      className="h-11 rounded-xl"
      disabled={pending}
      onPress={submit}
    >
      <Text>
        {pending ? "Saving..." : task ? "Save changes" : "Create task"}
      </Text>
    </Button>
  );

  return (
    <SheetScrollView contentContainerClassName="gap-3 pb-3">
      {fields}
      {submitButton}
    </SheetScrollView>
  );
}
