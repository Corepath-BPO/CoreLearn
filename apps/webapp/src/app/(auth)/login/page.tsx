import type { Metadata } from "next";
import { Suspense } from "react";

import { SignIn } from "@/components/auth/sign-in";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to continue.",
};

export default function LoginPage() {
  return (
    // The form reads `?next=` with useSearchParams, which needs a boundary.
    <Suspense>
      <SignIn />
    </Suspense>
  );
}
