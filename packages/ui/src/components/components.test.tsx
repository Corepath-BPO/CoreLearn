import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { isApplePlatform } from "../hooks/use-apple-keyboard";

import { Button } from "./button";
import { BadgeMedal } from "./badge-medal";
import { DueBadge } from "./due-badge";
import { EmptyState } from "./empty-state";
import { KbdHint } from "./kbd-hint";
import { LevelTag } from "./level-tag";
import { ProgressBar } from "./progress-bar";
import { ProgressRing } from "./progress-ring";
import { initialsOf, OrgInitials } from "./org-initials";
import { SegmentedControl } from "./segmented-control";
import { StreakChip } from "./streak-chip";
import { UnitStatusIcon } from "./unit-status-icon";

const NOW = new Date("2026-03-11T10:00:00Z");
const daysFromNow = (days: number) => new Date(NOW.getTime() + days * 86_400_000);

describe("ProgressBar", () => {
  it("exposes progress to assistive tech as a percentage", () => {
    render(<ProgressBar value={40} label="Workplace Safety progress" />);
    const bar = screen.getByRole("progressbar", { name: "Workplace Safety progress" });
    expect(bar).toHaveAttribute("aria-valuenow", "40");
  });

  it("shows time remaining rather than a bare percentage", () => {
    render(<ProgressBar value={40} label="Progress" minutesRemaining={12} />);
    expect(screen.getByText("12 min left")).toBeInTheDocument();
    expect(screen.queryByText("40%")).not.toBeInTheDocument();
  });

  it("clamps values that fall outside the range", () => {
    render(<ProgressBar value={140} label="Progress" />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
  });
});

describe("LevelTag", () => {
  it("says it is the level, and fills as many bars as the level is high", () => {
    const { container } = render(<LevelTag level="Intermediate" />);
    expect(container).toHaveTextContent("Level: Intermediate");
    expect(container.querySelectorAll("rect.fill-primary")).toHaveLength(2);
  });

  it("matches a suggested level whatever its case", () => {
    const { container } = render(<LevelTag level="level 3" />);
    expect(container.querySelectorAll("rect.fill-primary")).toHaveLength(3);
  });

  it("shows an organisation's own level by name alone, with no bars", () => {
    const { container } = render(<LevelTag level="Senior" />);
    expect(container).toHaveTextContent("Level: Senior");
    expect(container.querySelector("svg")).toBeNull();
  });
});

describe("ProgressRing", () => {
  it("is a labelled progressbar, not a decorative arc", () => {
    render(
      <ProgressRing value={75} label="Weekly goal">
        75%
      </ProgressRing>,
    );
    const ring = screen.getByRole("progressbar", { name: "Weekly goal" });
    expect(ring).toHaveAttribute("aria-valuenow", "75");
  });
});

describe("DueBadge", () => {
  it("pairs overdue wording with the overdue treatment", () => {
    render(<DueBadge due={daysFromNow(-2)} now={NOW} />);
    expect(screen.getByText("Overdue by 2 days")).toBeInTheDocument();
  });

  it("reads as completed regardless of the original due date", () => {
    render(<DueBadge due={daysFromNow(-9)} now={NOW} completed />);
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.queryByText(/Overdue/)).not.toBeInTheDocument();
  });

  it("renders nothing when there is no due date and nothing is complete", () => {
    const { container } = render(<DueBadge due={null} now={NOW} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("UnitStatusIcon", () => {
  it("names both the unit type and its state", () => {
    render(<UnitStatusIcon type="VIDEO" state="in-progress" />);
    expect(screen.getByLabelText("Video, in progress")).toBeInTheDocument();
  });

  it("marks a locked unit as locked rather than just greying it", () => {
    render(<UnitStatusIcon type="QUIZ" state="locked" />);
    expect(screen.getByLabelText("Quiz, locked")).toBeInTheDocument();
  });
});

describe("StreakChip", () => {
  it("invites a first streak instead of showing a zero", () => {
    render(<StreakChip weeks={0} />);
    expect(screen.getByText("Start a streak")).toBeInTheDocument();
  });

  it("counts in weeks, not days", () => {
    render(<StreakChip weeks={3} />);
    expect(screen.getByText("weeks")).toBeInTheDocument();
  });
});

describe("BadgeMedal", () => {
  it("shows the criteria while locked, so it reads as a goal", () => {
    render(<BadgeMedal name="Fast starter" criteria="Finish a course in a week" />);
    expect(screen.getByText("Finish a course in a week")).toBeInTheDocument();
    expect(screen.getByText("Locked")).toBeInTheDocument();
  });

  it("swaps to the earned date once earned", () => {
    render(
      <BadgeMedal
        name="Fast starter"
        criteria="Finish a course in a week"
        earned
        earnedOn="Earned 4 Mar"
      />,
    );
    expect(screen.getByText("Earned 4 Mar")).toBeInTheDocument();
    expect(screen.queryByText("Locked")).not.toBeInTheDocument();
  });
});

describe("EmptyState", () => {
  it("carries an action, because an empty state without one is a dead end", () => {
    render(
      <EmptyState
        title="No courses assigned yet"
        body="Browse the catalog to start learning."
        action={<Button>Browse catalog</Button>}
      />,
    );
    expect(screen.getByRole("button", { name: "Browse catalog" })).toBeInTheDocument();
  });
});

describe("SegmentedControl", () => {
  function Harness() {
    const [value, setValue] = useState<"in-progress" | "not-started" | "completed">(
      "in-progress",
    );
    return (
      <SegmentedControl
        label="Filter by status"
        value={value}
        onValueChange={setValue}
        options={[
          { value: "in-progress", label: "In progress" },
          { value: "not-started", label: "Not started" },
          { value: "completed", label: "Completed" },
        ]}
      />
    );
  }

  it("is a radiogroup with a single tab stop", () => {
    render(<Harness />);
    expect(
      screen.getByRole("radiogroup", { name: "Filter by status" }),
    ).toBeInTheDocument();

    const selected = screen.getByRole("radio", { name: "In progress" });
    expect(selected).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: "Completed" })).toHaveAttribute(
      "tabindex",
      "-1",
    );
  });

  it("moves selection with the arrow keys and wraps around", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.tab();
    expect(screen.getByRole("radio", { name: "In progress" })).toHaveFocus();

    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Not started" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Completed" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("selects on click", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <SegmentedControl
        label="View"
        value="list"
        onValueChange={onValueChange}
        options={[
          { value: "list", label: "List" },
          { value: "grid", label: "Grid" },
        ]}
      />,
    );

    await user.click(screen.getByRole("radio", { name: "Grid" }));
    expect(onValueChange).toHaveBeenCalledWith("grid");
  });
});

/**
 * A monogram is what somebody sees where their logo would be, so it has to
 * look chosen rather than truncated. "NO" for Northwind Group looks like a
 * string that ran out.
 */
describe("OrgInitials", () => {
  it.each([
    ["Northwind Group", "NG"],
    ["Northwind", "NO"],
    ["northwind group", "NG"],
    ["  Northwind   Group  ", "NG"],
    ["Acme Widgets International", "AW"],
    ["X", "X"],
    ["", "?"],
    ["   ", "?"],
  ])("turns %o into %o", (name, expected) => {
    expect(initialsOf(name)).toBe(expected);
  });

  it("is hidden from assistive tech, because the name is beside it", () => {
    const { container } = render(<OrgInitials name="Northwind Group" />);
    const badge = container.firstElementChild;
    expect(badge?.getAttribute("aria-hidden")).toBe("true");
    expect(badge?.textContent).toBe("NG");
  });
});

describe("KbdHint", () => {
  it("shows the platform's shortcut key for Mod: Ctrl off a Mac", () => {
    // jsdom reports no platform, which is what Windows and Linux look like here.
    render(<KbdHint keys={["Mod", "K"]} />);
    expect(screen.getByText("Ctrl").tagName).toBe("KBD");
    expect(screen.getByText("K").tagName).toBe("KBD");
  });

  it("knows an Apple platform from either of the browser's answers", () => {
    expect(isApplePlatform({ platform: "MacIntel" })).toBe(true);
    expect(isApplePlatform({ platform: "iPhone" })).toBe(true);
    expect(isApplePlatform({ userAgentData: { platform: "macOS" } })).toBe(true);
    expect(isApplePlatform({ platform: "Win32" })).toBe(false);
    expect(isApplePlatform({ userAgentData: { platform: "Windows" } })).toBe(false);
    expect(isApplePlatform(undefined)).toBe(false);
  });
});
