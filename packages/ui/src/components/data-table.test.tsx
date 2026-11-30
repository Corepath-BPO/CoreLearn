import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { DataTable, type DataTableColumn } from "./data-table";

type Row = { id: string; courseId: string };

const ROWS: Row[] = [
  { id: "e1", courseId: "c1" },
  { id: "e2", courseId: "c2" },
];

const TITLES = new Map([
  ["c1", "CoreLearn for Instructors"],
  ["c2", "Onboarding"],
]);

/** A column that looks its value up elsewhere, as the Enrolments table does. */
const columnsFor = (titles: Map<string, string>): DataTableColumn<Row>[] => [
  {
    id: "course",
    accessorFn: (row) => titles.get(row.courseId) ?? "Unknown course",
    header: "Course",
  },
];

// The rows come back before the list the lookup reads from; when the list
// arrives the columns change but the rows do not. The table used to keep the
// values it had cached from the first render, so every row read "Unknown
// course" for good, and searching matched the stale value.
describe("DataTable with a looked-up column", () => {
  it("shows the value once the lookup arrives after the rows", () => {
    const { rerender } = render(
      <DataTable
        columns={columnsFor(new Map())}
        data={ROWS}
        getRowId={(row) => row.id}
      />,
    );
    expect(screen.getAllByText("Unknown course")).toHaveLength(2);

    rerender(
      <DataTable columns={columnsFor(TITLES)} data={ROWS} getRowId={(row) => row.id} />,
    );
    expect(screen.getByText("CoreLearn for Instructors")).toBeTruthy();
    expect(screen.getByText("Onboarding")).toBeTruthy();
    expect(screen.queryByText("Unknown course")).toBeNull();
  });

  it("searches the value the lookup gave, not the one cached before it", async () => {
    const user = userEvent.setup();
    const props = {
      data: ROWS,
      getRowId: (row: Row) => row.id,
      searchPlaceholder: "Search by course",
    };
    const { rerender } = render(<DataTable columns={columnsFor(new Map())} {...props} />);
    rerender(<DataTable columns={columnsFor(TITLES)} {...props} />);

    await user.type(screen.getByPlaceholderText("Search by course"), "Onboarding");
    expect(screen.getByText("Onboarding")).toBeTruthy();
    expect(screen.queryByText("CoreLearn for Instructors")).toBeNull();
  });
});
