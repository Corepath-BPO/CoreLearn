import { describe, expect, it } from "vitest";

import {
  COURSE_COMPLETION_COLUMNS,
  LEARNER_PROGRESS_COLUMNS,
  courseCompletionTable,
  learnerProgressTable,
  reportCsv,
} from "./report-export";
import { toId } from "./primitives";

const person = (firstName: string, lastName = "Lovelace") => ({
  user: {
    id: toId("usr_1"),
    firstName,
    lastName,
    email: "ada@example.com",
    avatarUrl: null,
    role: "LEARNER" as const,
  },
  groupNames: ["Ops", "Sales"],
  assigned: 3,
  completed: 1,
  overdue: 0,
  minutesLearned: 20,
  lastActiveAt: null,
});

describe("a report as a file", () => {
  it("starts with a byte-order mark and the columns", () => {
    const csv = reportCsv(learnerProgressTable([]));
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1)).toBe(`${LEARNER_PROGRESS_COLUMNS.join(",")}\r\n`);
  });

  it("writes a person's row, groups joined", () => {
    const csv = reportCsv(learnerProgressTable([person("Ada")]));
    expect(csv).toContain("Ada,Lovelace,ada@example.com,Ops; Sales,3,1\r\n");
  });

  it("does not let a name somebody chose become a formula", () => {
    for (const lead of ["=", "+", "-", "@", "\t", "\r"]) {
      const [, row] = learnerProgressTable([person(`${lead}HYPERLINK("x")`)]);
      const csv = reportCsv([row!]).slice(1);
      expect(csv.replace(/^"/, "").startsWith(`'${lead}`)).toBe(true);
    }
  });

  it("writes a course's row, with no median as an empty cell", () => {
    const table = courseCompletionTable([
      {
        courseId: toId("crs_1"),
        title: "Safety, first",
        category: "Compliance",
        enrolled: 4,
        completed: 2,
        inProgress: 1,
        overdue: 1,
        completionRate: 50,
        lengthMinutes: 30,
        medianDaysToFinish: null,
      },
    ]);
    expect(table[0]).toEqual([...COURSE_COMPLETION_COLUMNS]);
    expect(reportCsv(table)).toContain('"Safety, first",Compliance,4,2,1,1,50,30,\r\n');
  });
});
