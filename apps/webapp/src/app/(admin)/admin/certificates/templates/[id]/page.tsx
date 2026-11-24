import type { Metadata } from "next";

import { CertificateDesigner } from "@/features/admin/delivery/certificate-designer";

export const metadata: Metadata = {
  title: "Certificate template",
  description: "How a template's certificates look and what they say.",
};

export default async function CertificateTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CertificateDesigner templateId={id} />;
}
