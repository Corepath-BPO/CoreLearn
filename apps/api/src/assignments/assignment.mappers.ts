import {
  AssignmentSchema,
  SubmissionSchema,
  type Assignment,
  type Submission,
} from "@corelearn/contracts";

import { iso, isoOrNull } from "../common/mappers.js";

export const ASSIGNMENT_SELECT = {
  id: true,
  unitId: true,
  title: true,
  instructions: true,
  dueAt: true,
  allowFiles: true,
  allowText: true,
  acceptedFileTypes: true,
  maxFileSizeBytes: true,
} as const;

type AssignmentRow = {
  id: string;
  unitId: string;
  title: string;
  instructions: string;
  dueAt: Date | null;
  allowFiles: boolean;
  allowText: boolean;
  acceptedFileTypes: string[];
  maxFileSizeBytes: number;
};

export function toAssignment(row: AssignmentRow): Assignment {
  return AssignmentSchema.parse({
    id: row.id,
    unitId: row.unitId,
    title: row.title,
    instructions: row.instructions,
    dueAt: isoOrNull(row.dueAt),
    allowFiles: row.allowFiles,
    allowText: row.allowText,
    acceptedFileTypes: row.acceptedFileTypes,
    maxFileSizeBytes: row.maxFileSizeBytes,
  });
}

export const SUBMISSION_SELECT = {
  id: true,
  assignmentId: true,
  userId: true,
  text: true,
  status: true,
  grade: true,
  feedback: true,
  gradedById: true,
  submittedAt: true,
  gradedAt: true,
  files: {
    select: { id: true, fileName: true, sizeBytes: true, url: true },
  },
  history: {
    // Oldest first. The timeline reads downwards, and the contract says so.
    orderBy: { at: "asc" },
    select: { id: true, kind: true, at: true, actorName: true, grade: true, note: true },
  },
} as const;

type SubmissionRow = {
  id: string;
  assignmentId: string;
  userId: string;
  text: string | null;
  status: Submission["status"];
  grade: number | null;
  feedback: string | null;
  gradedById: string | null;
  submittedAt: Date;
  gradedAt: Date | null;
  files: { id: string; fileName: string; sizeBytes: number; url: string }[];
  history: {
    id: string;
    kind: "SUBMITTED" | "GRADED" | "RETURNED";
    at: Date;
    actorName: string;
    grade: number | null;
    note: string | null;
  }[];
};

export function toSubmission(row: SubmissionRow): Submission {
  return SubmissionSchema.parse({
    id: row.id,
    assignmentId: row.assignmentId,
    userId: row.userId,
    files: row.files.map((file) => ({
      id: file.id,
      fileName: file.fileName,
      sizeBytes: file.sizeBytes,
      url: file.url,
    })),
    text: row.text,
    status: row.status,
    grade: row.grade,
    feedback: row.feedback,
    gradedById: row.gradedById,
    submittedAt: iso(row.submittedAt),
    gradedAt: isoOrNull(row.gradedAt),
    history: row.history.map((event) => ({
      id: event.id,
      kind: event.kind,
      at: iso(event.at),
      actorName: event.actorName,
      grade: event.grade,
      note: event.note,
    })),
  });
}
