import type { ReactNode } from "react";

import { AdminShell } from "@/components/shell/admin-shell";
import { TeachingProviders } from "@/components/teaching-providers";

/** The instructor area: administration's screens, on the courses they teach. */
export default function TeachLayout({ children }: { children: ReactNode }) {
  return (
    <TeachingProviders>
      <AdminShell>{children}</AdminShell>
    </TeachingProviders>
  );
}
