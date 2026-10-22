import type { Metadata } from "next";

import { CertificateDesigner } from "@/features/admin/delivery/certificate-designer";

export const metadata: Metadata = {
  title: "New certificate template",
  description: "How a new template's certificates look and what they say.",
};

export default function NewCertificateTemplatePage() {
  return <CertificateDesigner templateId={null} />;
}
