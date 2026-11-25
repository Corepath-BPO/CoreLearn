import type { ReactNode } from "react";

import { ConsoleAuthFrame } from "@/features/console/console-auth";

export default function ConsoleAccessLayout({ children }: { children: ReactNode }) {
  return <ConsoleAuthFrame>{children}</ConsoleAuthFrame>;
}
