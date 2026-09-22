"use client";

import { CheckCircle, Question, Warning } from "@phosphor-icons/react/dist/ssr";
import { useVerifyCertificate } from "@corelearn/api-client";

import { BrandMark } from "@corelearn/ui/components/brand";
import { Button } from "@corelearn/ui/components/button";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { formatLongDate } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-border py-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

/**
 * The public certificate check.
 *
 * Deliberately thin: a name, a course and two dates. Whoever opens this link
 * is checking a claim someone made to them, and everything beyond that —
 * scores, attempts, which other courses the person has taken — is none of
 * their business and is not in the response either.
 *
 * Expired reads as its own outcome rather than a failure. The certificate was
 * real; it has simply run out, and that distinction is the whole reason an
 * auditor is looking.
 */
export function VerificationResult({ code }: { code: string }) {
  const verification = useVerifyCertificate(code);

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-12">
      {/*
        CoreLearn's mark, not the issuing organisation's, and deliberately so.
        Everywhere else the organisation's logo replaces ours; here it would
        work against the page. An auditor is checking a claim Northwind made,
        and a verification page wearing Northwind's logo is Northwind vouching
        for itself. The issuer is named in the result, where it belongs.
      */}
      <div className="flex items-center gap-3 pb-8">
        <BrandMark size={32} />
        <p className="font-display text-lg">CoreLearn</p>
      </div>

      <h1 className="pb-2 font-display text-2xl text-balance">Certificate check</h1>
      <p className="pb-6 font-mono text-sm tracking-wide text-muted-foreground">{code}</p>

      {verification.isPending ? (
        <div className="space-y-3" aria-busy>
          <Skeleton className="h-24 w-full rounded-card" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ) : verification.error ? (
        <div className="rounded-card border border-border bg-card p-6">
          <p className="font-medium">This check could not run</p>
          <p className="pt-1 text-muted-foreground">{verification.error.message}</p>
          <Button className="mt-4" onClick={() => void verification.refetch()}>
            Try again
          </Button>
        </div>
      ) : verification.data ? (
        <Outcome data={verification.data} />
      ) : null}

      <p className="pt-10 text-sm text-muted-foreground">
        This page shows only what is needed to confirm the certificate. Nothing else about
        the learner is published here.
      </p>
    </main>
  );
}

function Outcome({
  data,
}: {
  data: NonNullable<ReturnType<typeof useVerifyCertificate>["data"]>;
}) {
  if (data.result === "NOT_FOUND") {
    return (
      <div className="rounded-card border border-border bg-card p-6">
        <div className="flex items-start gap-3">
          <Question
            size={24}
            weight={ICON_WEIGHT}
            aria-hidden
            className="mt-0.5 shrink-0 text-muted-foreground"
          />
          <div>
            <p className="text-lg font-medium">No certificate with this code</p>
            <p className="pt-1 text-pretty text-muted-foreground">
              Check the code for a typo — they are three groups separated by dashes. If it
              is right, this certificate was not issued by CoreLearn.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const expired = data.result === "EXPIRED";

  return (
    <div
      className={cn(
        "rounded-card border p-6",
        expired
          ? "border-warning-foreground/30 bg-warning-soft"
          : "border-primary bg-primary-soft",
      )}
    >
      <div className="flex items-start gap-3 pb-5">
        <span
          aria-hidden
          className={cn(
            "mt-0.5 shrink-0",
            expired ? "text-warning-foreground" : "text-primary-strong",
          )}
        >
          {expired ? (
            <Warning size={24} weight={ICON_WEIGHT} />
          ) : (
            <CheckCircle size={24} weight="fill" />
          )}
        </span>
        <div>
          <p className="text-lg font-medium">
            {expired ? "Genuine, but it has expired" : "This certificate is genuine"}
          </p>
          <p className="pt-1 text-pretty">
            {expired
              ? `${data.learnerName} completed this course, but the certificate lapsed on ${formatLongDate(new Date(data.expiresAt))}.`
              : `${data.learnerName} completed this course.`}
          </p>
        </div>
      </div>

      <dl className="text-sm">
        <Row label="Learner" value={data.learnerName} />
        <Row label="Course" value={data.title} />
        <Row label="Issued by" value={data.organizationName} />
        <Row label="Issued" value={formatLongDate(new Date(data.issuedAt))} />
        <Row
          label={expired ? "Expired" : "Valid until"}
          value={
            data.expiresAt === null
              ? "Does not expire"
              : formatLongDate(new Date(data.expiresAt))
          }
        />
      </dl>
    </div>
  );
}
