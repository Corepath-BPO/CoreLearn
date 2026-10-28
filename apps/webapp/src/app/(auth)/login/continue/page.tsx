import type { Metadata } from "next";

import { ContinueSignIn } from "@/components/auth/continue-sign-in";

export const metadata: Metadata = {
  title: "Signing in",
  description: "Signing you in to your organisation.",
};

export default function ContinueSignInPage() {
  return <ContinueSignIn />;
}
