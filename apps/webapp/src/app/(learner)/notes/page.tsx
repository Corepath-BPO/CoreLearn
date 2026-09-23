import type { Metadata } from "next";

import { MyNotes } from "@/features/notes/my-notes";

export const metadata: Metadata = {
  title: "Notes",
  description: "Every note you have taken, grouped by course.",
};

export default function NotesPage() {
  return <MyNotes />;
}
