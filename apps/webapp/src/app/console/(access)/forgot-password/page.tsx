import type { Metadata } from "next";

import { ConsoleForgotPassword } from "@/features/console/console-auth";

export const metadata: Metadata = { title: "Reset your password" };

export default function ConsoleForgotPasswordPage() {
  return <ConsoleForgotPassword />;
}
