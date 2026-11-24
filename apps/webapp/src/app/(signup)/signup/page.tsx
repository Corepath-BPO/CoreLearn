import type { Metadata } from "next";

import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = {
  title: "Create your organisation",
  description: "Set up workplace learning for your organisation.",
};

export default function SignupPage() {
  return <SignupForm />;
}
