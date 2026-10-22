"use client";

import { useMemo, useState } from "react";
import { ArrowSquareOut, Warning } from "@phosphor-icons/react/dist/ssr";
import { useAdminCertificates, useRevokeCertificate } from "@corelearn/api-client";
import {
  CertificateListParamsSchema,
  type CertificateListParams,
  type CertificateRow,
} from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { DataTable, type DataTableColumn } from "@corelearn/ui/components/data-table";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { CertificateIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { daysUntil, formatShortDate } from "@corelearn/ui/lib/format";

import { CertificateTemplates } from "@/features/admin/delivery/certificate-templates";
import { useFilterParam } from "@/lib/use-filter-param";

const ALL = "__all__";

/** The states the list can be filtered to, from the contract that defines them. */
const STATES = CertificateListParamsSchema.shape.state.unwrap().options;

/** Expiry, as a word rather than a date to work out. */
function ExpiryCell({ row }: { row: CertificateRow }) {
  const expiresAt = row.certificate.expiresAt;
  if (expiresAt === null) return <Badge variant="outline">No expiry</Badge>;

  const days = daysUntil(new Date(expiresAt));
  if (days < 0) {
    return (
      <Badge variant="destructive">
        <Warning weight={ICON_WEIGHT} aria-hidden />
        Expired
      </Badge>
    );
  }
  if (days <= 30) {
    return (
      <span className="inline-flex w-fit items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning-foreground">
        <Warning size={12} weight={ICON_WEIGHT} aria-hidden />
        {days === 0 ? "Today" : `${String(days)} days`}
      </span>
    );
  }
  return (
    <span className="text-muted-foreground tabular-nums">
      {formatShortDate(new Date(expiresAt))}
    </span>
  );
}

/**
 * Every certificate the organisation has issued.
 *
 * Revoking asks first and says what it does, because it is not reversible and
 * the public verification link stops working the moment it lands — which is
 * the entire point, and also the reason to be sure.
 */
export function AdminCertificates() {
  // In the address, so the dashboard's "expiring soon" card opens on them.
  const [state, setState] = useFilterParam("state", STATES, ALL);
  const [revoking, setRevoking] = useState<CertificateRow | null>(null);

  const params: CertificateListParams = {
    ...(state === ALL
      ? {}
      : { state: state as NonNullable<CertificateListParams["state"]> }),
    limit: 100,
  };
  const certificates = useAdminCertificates(params);
  const revoke = useRevokeCertificate();

  const columns = useMemo<DataTableColumn<CertificateRow>[]>(
    () => [
      {
        id: "learner",
        accessorFn: (row) => row.certificate.learnerName,
        header: "Person",
        cell: ({ row }) => (
          <span className="font-medium">{row.original.certificate.learnerName}</span>
        ),
      },
      {
        id: "course",
        accessorFn: (row) => row.courseTitle,
        header: "Course",
      },
      {
        id: "issuedAt",
        accessorFn: (row) => row.certificate.issuedAt,
        header: "Issued",
        cell: ({ row }) => (
          <span className="text-muted-foreground tabular-nums">
            {formatShortDate(new Date(row.original.certificate.issuedAt))}
          </span>
        ),
      },
      {
        id: "expiry",
        accessorFn: (row) => row.certificate.expiresAt ?? "",
        header: "Expires",
        cell: ({ row }) => <ExpiryCell row={row.original} />,
      },
      {
        id: "code",
        accessorFn: (row) => row.certificate.verificationCode,
        header: "Code",
        cell: ({ row }) => (
          <a
            href={`/verify/${row.original.certificate.verificationCode}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-mono text-xs underline-offset-4 hover:underline"
          >
            {row.original.certificate.verificationCode}
            <ArrowSquareOut size={12} weight={ICON_WEIGHT} aria-hidden />
          </a>
        ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setRevoking(row.original);
            }}
          >
            Revoke
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <>
      <PageHeader
        title="Certificates"
        description="Everything the organisation has issued, and what is lapsing."
      />

      {revoking ? (
        <div className="mb-6 flex max-w-3xl flex-wrap items-center gap-3 rounded-card border border-destructive/40 bg-destructive/5 p-4">
          <p className="min-w-0 flex-1 text-pretty">
            Revoke {revoking.certificate.learnerName}&rsquo;s {revoking.courseTitle}{" "}
            certificate? The public check link stops working straight away, and there is
            no undo.
          </p>
          <Button
            variant="destructive"
            disabled={revoke.isPending}
            onClick={() => {
              revoke.mutate(revoking.certificate.id, {
                onSuccess: () => {
                  setRevoking(null);
                },
              });
            }}
          >
            {revoke.isPending ? "Revoking…" : "Yes, revoke it"}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setRevoking(null);
            }}
          >
            Keep it
          </Button>
        </div>
      ) : null}

      {revoke.error ? (
        <p role="alert" className="pb-4 text-sm text-destructive">
          {revoke.error.message}
        </p>
      ) : null}

      <DataTable
        columns={columns}
        data={certificates.data?.items ?? []}
        getRowId={(row) => row.certificate.id}
        density="compact"
        pageSize={25}
        searchPlaceholder="Search by name, course or code"
        loading={certificates.isPending}
        {...(certificates.error
          ? {
              error: {
                message: certificates.error.message,
                retry: () => void certificates.refetch(),
              },
            }
          : {})}
        toolbar={
          <>
            <Label htmlFor="cert-state" className="sr-only">
              Expiry
            </Label>
            <Select value={state} onValueChange={setState}>
              <SelectTrigger id="cert-state" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All certificates</SelectItem>
                <SelectItem value="valid">In good standing</SelectItem>
                <SelectItem value="expiring">Expiring soon</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
        emptyState={
          <EmptyState
            size="sm"
            illustration={<CertificateIllustration size={72} />}
            title={state === ALL ? "Nothing issued yet" : "Nothing in that state"}
            body={
              state === ALL
                ? "Certificates appear here as people finish courses that award them."
                : "Try another expiry filter."
            }
            {...(state === ALL
              ? {}
              : {
                  action: (
                    <Button
                      onClick={() => {
                        setState(ALL);
                      }}
                    >
                      Show all certificates
                    </Button>
                  ),
                })}
          />
        }
        noResultsState={
          <EmptyState
            size="sm"
            illustration={<CertificateIllustration size={72} />}
            title="Nothing matches that search"
            body="Try a name, a course title, or a verification code."
          />
        }
      />

      <CertificateTemplates />
    </>
  );
}
