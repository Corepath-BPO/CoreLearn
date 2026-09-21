import type { ReactNode } from "react";

import { LearnerShell } from "@/components/shell/learner-shell";

export default function LearnerLayout({ children }: { children: ReactNode }) {
  return <LearnerShell>{children}</LearnerShell>;
}
