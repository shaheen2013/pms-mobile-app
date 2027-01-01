import { fireEvent, render, screen } from "@testing-library/react-native";
import { PortalHost } from "@rn-primitives/portal";

import { ProjectKnowledgeTab } from "@/features/projects/project-knowledge-tab";
import type { DiscoveryLogItem, ProjectBriefItem } from "@/lib/api/types";

const bullet = (id: string, content: unknown[]) => ({
  id,
  type: "bulletListItem",
  props: {},
  content,
  children: [],
});
const text = (value: string, styles = {}) => ({
  type: "text",
  text: value,
  styles,
});

const briefs: ProjectBriefItem[] = [
  {
    id: 1,
    question_label: "WHOM?",
    question: "Who are we building it for?",
    answer: JSON.stringify([
      bullet("a", [text("Business owners")]),
      bullet("b", [
        text("Priority to confirm:", { bold: true }),
        text(" Which audience?"),
      ]),
    ]),
  },
  {
    id: 2,
    question: "Links",
    answer: JSON.stringify([
      bullet("c", [
        text("Live - "),
        {
          type: "link",
          href: "https://example.com/",
          content: [text("https://example.com/")],
        },
      ]),
    ]),
  },
  {
    id: 3,
    question: "Empty",
    answer: JSON.stringify([{ id: "d", type: "paragraph", content: [] }]),
  },
];

const discovery: DiscoveryLogItem[] = [
  {
    id: 9,
    question: JSON.stringify([bullet("e", [text("Where do visitors leave?")])]),
    finding: JSON.stringify([bullet("f", [text("At the rates table")])]),
  },
];

async function renderTab() {
  await render(
    <>
      <ProjectKnowledgeTab
        canViewBrief
        canViewDiscovery
        canViewCompetitor={false}
        canViewDocuments={false}
        briefs={briefs}
        discovery={discovery}
        competitors={[]}
        documents={[]}
        loading={false}
        error={null}
      />
      <PortalHost />
    </>,
  );
}

describe("ProjectKnowledgeTab rich text", () => {
  test("rows preview readable text instead of BlockNote JSON", async () => {
    await renderTab();
    expect(
      screen.getByText("Business owners Priority to confirm: Which audience?"),
    ).toBeTruthy();
    expect(screen.getByText("Live - https://example.com/")).toBeTruthy();
    expect(screen.getByText("Where do visitors leave?")).toBeTruthy();
    expect(screen.getByText("At the rates table")).toBeTruthy();
    expect(screen.queryByText(/bulletListItem|"type"/)).toBeNull();
  });

  test("brief detail shows the question and each bullet", async () => {
    await renderTab();
    await fireEvent.press(screen.getByText("WHOM?"));
    expect(await screen.findByText("Who are we building it for?")).toBeTruthy();
    expect(screen.getByText("Business owners")).toBeTruthy();
    expect(screen.getAllByText("•")).toHaveLength(2);
    expect(screen.queryByText(/bulletListItem/)).toBeNull();
  });

  test("an empty BlockNote answer shows the empty message", async () => {
    await renderTab();
    await fireEvent.press(screen.getByText("Empty"));
    expect(
      await screen.findByText("No detailed content provided."),
    ).toBeTruthy();
  });

  test("search matches visible text, not JSON keys", async () => {
    await renderTab();
    const input = screen.getByLabelText("Search product knowledge");
    await fireEvent.changeText(input, "bulletListItem");
    expect(screen.queryByText("WHOM?")).toBeNull();
    await fireEvent.changeText(input, "business owners");
    expect(screen.getByText("WHOM?")).toBeTruthy();
    expect(screen.queryByText("Links")).toBeNull();
  });
});
