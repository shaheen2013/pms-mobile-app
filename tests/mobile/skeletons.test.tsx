import { describe, expect, test } from "@jest/globals";
import { render } from "@testing-library/react-native";
import { ApiFeedback } from "@/components/ui/api-feedback";
import {
  CardListSkeleton,
  CommentListSkeleton,
  CompactRowSkeleton,
  DashboardSkeleton,
  KanbanBoardSkeleton,
  TaskDetailSkeleton,
} from "@/components/ui/app-skeletons";

describe("Skeleton loading system", () => {
  test("ApiFeedback renders domain skeletons instead of Loading... text", async () => {
    const compact = await render(<ApiFeedback loading />);
    expect(compact.getByLabelText("Loading list")).toBeTruthy();
    expect(compact.queryByText(/Loading\.\.\./i)).toBeNull();

    const cards = await render(
      <ApiFeedback loading skeletonVariant="cards" />,
    );
    expect(cards.getByLabelText("Loading items")).toBeTruthy();

    const comments = await render(
      <ApiFeedback loading skeletonVariant="comments" />,
    );
    expect(comments.getByLabelText("Loading comments")).toBeTruthy();

    const detail = await render(
      <ApiFeedback loading skeletonVariant="detail" />,
    );
    expect(detail.getByLabelText("Loading task details")).toBeTruthy();
  });

  test("domain skeletons render accessible progressbar containers", async () => {
    const kanban = await render(<KanbanBoardSkeleton />);
    expect(kanban.getByLabelText("Loading board columns")).toBeTruthy();

    const dash = await render(<DashboardSkeleton />);
    expect(dash.getByLabelText("Loading dashboard")).toBeTruthy();

    const list = await render(<CardListSkeleton count={2} showProgress showAvatars />);
    expect(list.getByLabelText("Loading items")).toBeTruthy();

    const rows = await render(<CompactRowSkeleton count={2} />);
    expect(rows.getByLabelText("Loading list")).toBeTruthy();

    const thread = await render(<CommentListSkeleton count={2} />);
    expect(thread.getByLabelText("Loading comments")).toBeTruthy();

    const taskDetail = await render(<TaskDetailSkeleton />);
    expect(taskDetail.getByLabelText("Loading task details")).toBeTruthy();
  });
});
