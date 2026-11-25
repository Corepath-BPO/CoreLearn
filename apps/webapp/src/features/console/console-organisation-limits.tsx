"use client";

import { useId, useState, type FormEvent } from "react";
import { ApiClientError, useSetOrganisationLimits } from "@corelearn/api-client";
import {
  BYTES_PER_GB,
  ORGANISATION_FEATURES,
  SetOrganisationLimitsRequestSchema,
  type ConsoleOrganisationDetail as Organisation,
  type OrganisationFeature,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { formatCount } from "@corelearn/ui/lib/format";

import { formatDateTime } from "@/features/console/console-lists";
import { formatStorage } from "@/features/console/console-organisation";
import { Notice, Panel, Pill, type PillTone } from "@/features/console/console-shell";

/** What somebody typed in a limit box: a whole number, nothing for no limit, or a mistake. */
function readLimit(text: string): number | null | "invalid" {
  const trimmed = text.trim().replaceAll(",", "");
  if (trimmed.length === 0) return null;
  return /^\d+$/.test(trimmed) ? Number(trimmed) : "invalid";
}

const asText = (value: number | null) => (value === null ? "" : String(value));

/** Amber once nine-tenths is used, red at the limit. */
function toneFor(used: number, limit: number | null): PillTone {
  if (limit === null) return "good";
  if (used >= limit) return "bad";
  return used / limit >= 0.9 ? "waiting" : "good";
}

/**
 * How much the organisation may hold and which features it has. Set by hand
 * here until plans and billing arrive; every save says why, and is kept.
 */
export function OrganisationLimitsTab({
  data,
  canEdit,
}: {
  data: Organisation;
  canEdit: boolean;
}) {
  const save = useSetOrganisationLimits(data.id);
  const [seats, setSeats] = useState(asText(data.limits.seatLimit));
  const [storage, setStorage] = useState(asText(data.limits.storageLimitGb));
  const [courses, setCourses] = useState(asText(data.limits.publishedCourseLimit));
  const [features, setFeatures] = useState(data.features);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const seatsId = useId();
  const storageId = useId();
  const coursesId = useId();
  const reasonId = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    const read = {
      seatLimit: readLimit(seats),
      storageLimitGb: readLimit(storage),
      publishedCourseLimit: readLimit(courses),
    };
    const parsed = SetOrganisationLimitsRequestSchema.safeParse({
      // Not a number at all fails the schema with its own sentence.
      seatLimit: read.seatLimit === "invalid" ? Number.NaN : read.seatLimit,
      storageLimitGb:
        read.storageLimitGb === "invalid" ? Number.NaN : read.storageLimitGb,
      publishedCourseLimit:
        read.publishedCourseLimit === "invalid" ? Number.NaN : read.publishedCourseLimit,
      features,
      reason,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? "reason")] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    save.mutate(parsed.data, {
      onSuccess: () => {
        setReason("");
        setSaved(true);
      },
    });
  }

  const serverFields =
    save.error instanceof ApiClientError ? (save.error.fieldErrors ?? {}) : {};
  const problem = (field: string) => errors[field] ?? serverFields[field]?.[0];
  const failed =
    save.error && Object.keys(serverFields).length === 0 ? save.error.message : null;

  const changes = data.history.filter((event) => event.action === "organisation.limits");
  const storageLimitBytes =
    data.limits.storageLimitGb === null
      ? null
      : data.limits.storageLimitGb * BYTES_PER_GB;
  const seatsLeft =
    data.limits.seatLimit === null ? null : data.limits.seatLimit - data.usage.seats;

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <div className="flex flex-wrap items-start gap-6">
        <Panel className="flex min-w-0 flex-[3_1_480px] flex-col gap-4 px-6 py-5">
          <div>
            <h2 className="text-[19px] font-semibold">Limits</h2>
            <p className="mt-1 text-sm text-pretty text-muted-foreground">
              Leave a box empty for no limit. Nothing already there is ever removed by a
              lower limit; the organisation just cannot add more.
            </p>
          </div>

          <LimitField
            id={seatsId}
            label="People"
            value={seats}
            disabled={!canEdit}
            problem={problem("seatLimit")}
            onChange={setSeats}
            pill={
              <Pill tone={toneFor(data.usage.seats, data.limits.seatLimit)}>
                {formatCount(data.usage.seats)} in use
                {seatsLeft === null
                  ? ""
                  : ` · ${formatCount(Math.max(0, seatsLeft))} left`}
              </Pill>
            }
            hint="Counts active and invited people. At the limit, nobody can be invited or reactivated."
          />
          <LimitField
            id={storageId}
            label="Storage, in GB"
            value={storage}
            disabled={!canEdit}
            problem={problem("storageLimitGb")}
            onChange={setStorage}
            divided
            pill={
              <Pill tone={toneFor(data.usage.storageBytes, storageLimitBytes)}>
                {formatStorage(data.usage.storageBytes)} in use
              </Pill>
            }
            hint="Videos, documents and images. At the limit, new uploads are refused; everything already uploaded keeps working."
          />
          <LimitField
            id={coursesId}
            label="Published courses"
            value={courses}
            disabled={!canEdit}
            problem={problem("publishedCourseLimit")}
            onChange={setCourses}
            divided
            pill={
              <Pill
                tone={toneFor(
                  data.usage.publishedCourses,
                  data.limits.publishedCourseLimit,
                )}
              >
                {formatCount(data.usage.publishedCourses)} published
              </Pill>
            }
            hint="Drafts are not counted. At the limit, another course cannot be published until one is archived."
          />
        </Panel>

        <Panel className="flex min-w-0 flex-[2_1_340px] flex-col px-6 py-5">
          <h2 className="text-[19px] font-semibold">Features</h2>
          <p className="mt-1 mb-2.5 text-sm text-pretty text-muted-foreground">
            Switching one off hides it from the organisation. Nothing they made with it is
            deleted, and it comes back when switched on again.
          </p>
          {ORGANISATION_FEATURES.map((feature) => (
            <FeatureSwitch
              key={feature.key}
              feature={feature}
              checked={features[feature.key]}
              disabled={!canEdit}
              onChange={(on) => {
                setFeatures({ ...features, [feature.key]: on });
              }}
            />
          ))}
        </Panel>
      </div>

      {canEdit ? (
        <Panel className="flex flex-col gap-2.5 px-6 py-[18px]">
          <Label htmlFor={reasonId}>
            Why are you changing this?{" "}
            <span className="font-normal text-muted-foreground">(for the audit log)</span>
          </Label>
          <Input
            id={reasonId}
            value={reason}
            aria-invalid={Boolean(problem("reason"))}
            aria-describedby={problem("reason") ? `${reasonId}-error` : undefined}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
          {problem("reason") ? (
            <p id={`${reasonId}-error`} className="text-sm text-destructive">
              {problem("reason")}
            </p>
          ) : null}
          {failed ? <Notice tone="bad">{failed}</Notice> : null}
          {saved ? <Notice tone="good">Saved. It applies from now.</Notice> : null}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-[13px] text-muted-foreground">
              Changes apply as soon as you save. The organisation&rsquo;s administrators
              are not emailed.
            </span>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save limits and features"}
            </Button>
          </div>
        </Panel>
      ) : (
        <p className="text-sm text-muted-foreground">
          Your role can see these and cannot change them.
        </p>
      )}

      <Panel className="overflow-hidden">
        <h2 className="px-5 py-4 text-[17px] font-semibold">Earlier changes</h2>
        {changes.length === 0 ? (
          <p className="border-t border-border px-5 py-5 text-sm text-muted-foreground">
            Nobody has changed this organisation&rsquo;s limits or features.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="bg-muted text-left text-muted-foreground">
                  <th scope="col" className="px-5 py-2.5 font-semibold">
                    When
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Who
                  </th>
                  <th scope="col" className="px-5 py-2.5 font-semibold">
                    What changed, and why
                  </th>
                </tr>
              </thead>
              <tbody>
                {changes.map((event) => (
                  <tr key={event.id} className="border-t border-border align-top">
                    <td className="px-5 py-3 whitespace-nowrap">
                      {formatDateTime(event.createdAt)}
                    </td>
                    <td className="px-3 py-3">{event.staffEmail}</td>
                    <td className="px-5 py-3 text-pretty">{event.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </form>
  );
}

function LimitField({
  id,
  label,
  value,
  disabled,
  problem,
  onChange,
  pill,
  hint,
  divided = false,
}: {
  id: string;
  label: string;
  value: string;
  disabled: boolean;
  problem: string | undefined;
  onChange: (value: string) => void;
  pill: React.ReactNode;
  hint: string;
  divided?: boolean;
}) {
  return (
    <div
      className={
        divided
          ? "flex flex-col gap-1.5 border-t border-border pt-4"
          : "flex flex-col gap-1.5"
      }
    >
      <Label htmlFor={id}>{label}</Label>
      <div className="flex flex-wrap items-center gap-3">
        <Input
          id={id}
          className="w-[120px]"
          inputMode="numeric"
          placeholder="No limit"
          value={value}
          disabled={disabled}
          aria-invalid={Boolean(problem)}
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
        {pill}
      </div>
      <p
        id={`${id}-hint`}
        className={
          problem ? "text-[13px] text-destructive" : "text-[13px] text-muted-foreground"
        }
      >
        {problem ?? hint}
      </p>
    </div>
  );
}

function FeatureSwitch({
  feature,
  checked,
  disabled,
  onChange,
}: {
  feature: { key: OrganisationFeature; label: string; description: string };
  checked: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-start gap-3 border-t border-border py-2.5">
      <input
        id={id}
        type="checkbox"
        className="mt-0.5 size-5 shrink-0 accent-[var(--color-primary-strong)]"
        checked={checked}
        disabled={disabled}
        aria-describedby={`${id}-about`}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      <div>
        <Label htmlFor={id} className="cursor-pointer font-semibold">
          {feature.label}
        </Label>
        <p id={`${id}-about`} className="text-[13px] text-muted-foreground">
          {feature.description}
        </p>
      </div>
    </div>
  );
}
