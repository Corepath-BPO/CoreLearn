import type { Metadata } from "next";

import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot password",
  description: "Get a link to set a new password.",
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
