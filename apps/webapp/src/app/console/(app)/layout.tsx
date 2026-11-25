import type { ReactNode } from "react";

import { ConsoleShell } from "@/features/console/console-shell";

export default function ConsoleAppLayout({ children }: { children: ReactNode }) {
  return <ConsoleShell>{children}</ConsoleShell>;
}
