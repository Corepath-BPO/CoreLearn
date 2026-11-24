"use client";

import Link from "next/link";
import { useCertificateTemplates } from "@corelearn/api-client";

import { Label } from "@corelearn/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";

import { describeExpiry } from "@/features/admin/delivery/certificate-templates";

const NONE = "__none__";

/**
 * Which certificate finishing this awards, if any. Shared by a course's
 * settings and the path builder, which both name a template.
 */
export function CertificatePicker({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string | null;
  onChange: (templateId: string | null) => void;
}) {
  const templates = useCertificateTemplates();
  const options = templates.data ?? [];

  return (
    <div className="max-w-80">
      <Label htmlFor={id}>Certificate</Label>
      <Select
        value={value ?? NONE}
        disabled={templates.isPending}
        onValueChange={(next) => {
          onChange(next === NONE ? null : next);
        }}
      >
        <SelectTrigger id={id} className="mt-2 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>No certificate</SelectItem>
          {options.map((template) => (
            <SelectItem key={template.id} value={template.id}>
              {template.name} · {describeExpiry(template.expiresAfterDays).toLowerCase()}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="pt-1.5 text-sm text-pretty text-muted-foreground">
        Issued when somebody finishes.{" "}
        <Link
          href="/admin/certificates"
          className="font-medium text-primary-strong hover:underline"
        >
          Manage templates
        </Link>
      </p>
    </div>
  );
}
