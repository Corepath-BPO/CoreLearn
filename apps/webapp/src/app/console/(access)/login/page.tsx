import type { Metadata } from "next";
import { Suspense } from "react";

import { ConsoleSignIn } from "@/features/console/console-auth";

export const metadata: Metadata = { title: "Staff sign-in" };

export default function ConsoleLoginPage() {
  // The form reads `?next=`, which needs a boundary of its own.
  return (
    <Suspense>
      <ConsoleSignIn />
    </Suspense>
  );
}
