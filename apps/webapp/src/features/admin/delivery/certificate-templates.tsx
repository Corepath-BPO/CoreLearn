"use client";

import Link from "next/link";
import { PencilSimple, Plus } from "@phosphor-icons/react/dist/ssr";
import { useCertificateTemplates, useTenant } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { CertificateSheet } from "@/features/certificates/certificate-sheet";

/** "Never expires", "Lasts a year", "Lasts 90 days". */
export function describeExpiry(days: number | null): string {
  if (days === null) return "Never expires";
  if (days === 365) return "Lasts a year";
  return `Lasts ${String(days)} ${days === 1 ? "day" : "days"}`;
}

/** A stand-in for a learner, so a thumbnail looks like a certificate rather than a form. */
const SAMPLE = {
  learnerName: "Alex Morgan",
  title: "Workplace safety essentials",
  issuedAt: "2026-01-15T09:00:00.000Z",
  verificationCode: "AB12-CD34",
};

/**
 * What the organisation can award, each shown as it looks.
 *
 * A course or path names one of these in its settings, and finishing it
 * issues a certificate from it. Every organisation starts with one; the
 * designer is where more are made and where each one's look, wording and
 * lifetime are set — a forklift licence that lapses after a year is a
 * different certificate from an induction that never does. DECISIONS 195, 198.
 */
export function CertificateTemplates() {
  const templates = useCertificateTemplates();
  const tenant = useTenant();

  return (
    <section aria-labelledby="templates-heading" className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-4">
        <div>
          <h2 id="templates-heading" className="font-display text-xl">
            Templates
          </h2>
          <p className="pt-1 text-sm text-pretty text-muted-foreground">
            What a course or path awards, and how it looks. Choose one in a course&rsquo;s
            settings or in the path builder.
          </p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/certificates/templates/new">
            <Plus weight={ICON_WEIGHT} aria-hidden />
            New template
          </Link>
        </Button>
      </div>

      {templates.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy>
          <Skeleton className="h-64 rounded-card" />
          <Skeleton className="h-64 rounded-card" />
        </div>
      ) : templates.error ? (
        <p role="alert" className="text-sm text-destructive">
          {templates.error.message}
        </p>
      ) : templates.data.length === 0 ? (
        <p className="rounded-card border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No templates yet. Add one, and courses can start awarding certificates.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {templates.data.map((template) => (
            <li
              key={template.id}
              className="group relative flex flex-col overflow-hidden rounded-card border border-border bg-card transition-colors hover:border-primary/50"
            >
              <div className="bg-muted/40 p-4">
                <CertificateSheet
                  certificate={SAMPLE}
                  organizationName={tenant.data?.name ?? ""}
                  design={template.design}
                  decorative
                  className="pointer-events-none"
                />
              </div>
              <div className="flex items-center gap-3 border-t border-border px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{template.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {describeExpiry(template.expiresAfterDays)}
                  </p>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link
                    href={`/admin/certificates/templates/${template.id}` as never}
                    aria-label={`Edit ${template.name}`}
                    // The whole card is the target; the button is where it says so.
                    className="after:absolute after:inset-0 after:content-['']"
                  >
                    <PencilSimple weight={ICON_WEIGHT} aria-hidden />
                    Edit
                  </Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
