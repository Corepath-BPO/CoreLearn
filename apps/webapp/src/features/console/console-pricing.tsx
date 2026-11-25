"use client";

import { useId, useState, type FormEvent } from "react";
import {
  ApiClientError,
  useConsolePricing,
  useConsoleSession,
  useUpdatePricing,
} from "@corelearn/api-client";
import {
  centsFromDollars,
  dollarsFieldValue,
  FREE_UP_TO_MAX,
  formatDollars,
  hasStaffPermission,
  peopleCount,
  TEAM_PRICE_MAX_CENTS,
  type ConsolePricing,
  type WebsitePricing,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { formatRelativeDay } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import {
  ConsoleError,
  ConsoleHeader,
  Notice,
  Panel,
} from "@/features/console/console-shell";

/** Team sizes the preview prices, the same three the website's calculator offers. */
const EXAMPLES = [8, 40, 150] as const;

const PRICE_ERROR = "Enter dollars and cents, like 4 or 4.50, from $0.01 to $999.99.";
const FREE_ERROR = "Enter a whole number of people, from 1 to 1,000.";

/**
 * What the website quotes: the Team plan's price per person and how many
 * people are free. Managers and super admins change it; everyone else sees
 * it. The website picks a change up within a minute (DECISIONS 258).
 */
export function ConsolePricingPage() {
  const session = useConsoleSession();
  const pricing = useConsolePricing();
  const canEdit = hasStaffPermission(session.data, "pricing:edit");
  // Which save to thank somebody for. Up here, because the form below starts
  // again after every save; and a change made since by anybody hides it.
  const [savedVersion, setSavedVersion] = useState<string | null>(null);
  const stored = pricing.data?.pricing;

  return (
    <>
      <ConsoleHeader
        title="Pricing"
        description="What the website quotes: the Team plan's price and how many people are free. It changes the pricing page, the home page and the features page. Nobody is billed; CoreLearn does not charge organisations yet."
      />

      {pricing.isPending ? (
        <div className="flex flex-wrap gap-6" aria-busy>
          <Skeleton className="h-80 min-w-0 flex-[3_1_420px]" />
          <Skeleton className="h-80 min-w-0 flex-[2_1_320px]" />
        </div>
      ) : pricing.error ? (
        <ConsoleError error={pricing.error} onRetry={() => void pricing.refetch()} />
      ) : stored ? (
        <>
          {canEdit ? (
            // Keyed by when it last changed, so a save — anyone's — starts the
            // form again from what is stored.
            <PricingForm
              key={stored.updatedAt}
              stored={stored}
              onSaved={setSavedVersion}
              onEdit={() => {
                setSavedVersion(null);
              }}
            />
          ) : (
            <PricingReadOnly stored={stored} />
          )}
          {savedVersion === stored.updatedAt ? (
            <Notice tone="good">
              <span className="font-semibold">Saved.</span> The pricing page, home page
              and features page show the new prices within a minute.
            </Notice>
          ) : null}
          <RecentChanges history={pricing.data.history} />
        </>
      ) : null}
    </>
  );
}

function PricingForm({
  stored,
  onSaved,
  onEdit,
}: {
  stored: WebsitePricing;
  /** Called with the version the save produced. */
  onSaved: (updatedAt: string) => void;
  onEdit: () => void;
}) {
  const update = useUpdatePricing();
  const priceId = useId();
  const freeId = useId();
  const [price, setPrice] = useState(() => dollarsFieldValue(stored.teamPriceCents));
  const [free, setFree] = useState(() => String(stored.freeUpTo));
  const [touched, setTouched] = useState({ price: false, free: false });
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});

  const cents = centsFromDollars(price);
  const priceOk = cents !== null && cents >= 1 && cents <= TEAM_PRICE_MAX_CENTS;
  const freeNumber = /^\d{1,4}$/.test(free.trim()) ? Number(free.trim()) : null;
  const freeOk = freeNumber !== null && freeNumber >= 1 && freeNumber <= FREE_UP_TO_MAX;

  // An empty field is somebody mid-edit, not a mistake, until they leave it.
  const priceError =
    serverErrors.teamPriceCents ??
    (!priceOk && (price.trim() !== "" || touched.price) ? PRICE_ERROR : null);
  const freeError =
    serverErrors.freeUpTo ??
    (!freeOk && (free.trim() !== "" || touched.free) ? FREE_ERROR : null);

  // What the preview prices: what is typed when it reads, else what is stored.
  const shown = {
    teamPriceCents: priceOk ? cents : stored.teamPriceCents,
    freeUpTo: freeOk ? freeNumber : stored.freeUpTo,
  };
  const dirty =
    (priceOk ? cents : NaN) !== stored.teamPriceCents ||
    (freeOk ? freeNumber : NaN) !== stored.freeUpTo;
  const canSave = priceOk && freeOk && dirty && !update.isPending;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched({ price: true, free: true });
    if (!priceOk || !freeOk || !dirty) return;
    setServerErrors({});
    try {
      const result = await update.mutateAsync({
        teamPriceCents: cents,
        freeUpTo: freeNumber,
      });
      // Awaited rather than passed to mutate(): a save replaces this form
      // (see its key), and mutate()'s callbacks do not run once it is gone.
      onSaved(result.pricing.updatedAt);
    } catch (error) {
      if (error instanceof ApiClientError && error.fieldErrors) {
        setServerErrors(
          Object.fromEntries(
            Object.entries(error.fieldErrors).map(([key, messages]) => [
              key,
              messages[0] ?? "",
            ]),
          ),
        );
      }
      // Anything else is shown from update.error, below the buttons.
    }
  }

  function edited() {
    onEdit();
    setServerErrors({});
    update.reset();
  }

  const failed =
    update.error && !(update.error instanceof ApiClientError && update.error.fieldErrors)
      ? update.error.message
      : null;

  const hint =
    priceError || freeError
      ? "Fix the field marked in red to save."
      : !priceOk || !freeOk
        ? "Enter a price and a number of people to save."
        : dirty
          ? `Not saved yet. The website still says: ${sentenceFor(stored)}`
          : "Saved prices reach the website within a minute.";

  return (
    <div className="flex flex-wrap items-start gap-6">
      <Panel
        aria-labelledby={`${priceId}-heading`}
        className="flex min-w-0 flex-[3_1_420px] flex-col gap-5 p-6"
      >
        <form
          onSubmit={(event) => {
            void submit(event);
          }}
          className="flex flex-col gap-5"
          noValidate
        >
          <div>
            <h2 id={`${priceId}-heading`} className="text-[19px] font-semibold">
              Team plan
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              In US dollars, before sales tax. The Free and Business plans have no price
              to set.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={priceId}>Price per person, per month</Label>
              <div className="relative">
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center font-semibold text-muted-foreground"
                >
                  $
                </span>
                <Input
                  id={priceId}
                  inputMode="decimal"
                  autoComplete="off"
                  value={price}
                  className="h-11 pl-7 text-lg font-semibold"
                  aria-invalid={Boolean(priceError)}
                  aria-describedby={`${priceId}-help`}
                  onChange={(event) => {
                    setPrice(event.target.value);
                    edited();
                  }}
                  onBlur={() => {
                    setTouched((before) => ({ ...before, price: true }));
                  }}
                />
              </div>
              <p
                id={`${priceId}-help`}
                className={cn(
                  "text-[13px]",
                  priceError ? "font-semibold text-destructive" : "text-muted-foreground",
                )}
              >
                {priceError ??
                  "Charged for each active person once a team is past the free limit. Cents are fine."}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={freeId}>Free for up to</Label>
              <div className="relative">
                <Input
                  id={freeId}
                  inputMode="numeric"
                  autoComplete="off"
                  value={free}
                  className="h-11 pr-20 text-lg font-semibold"
                  aria-invalid={Boolean(freeError)}
                  aria-describedby={`${freeId}-unit ${freeId}-help`}
                  onChange={(event) => {
                    setFree(event.target.value);
                    edited();
                  }}
                  onBlur={() => {
                    setTouched((before) => ({ ...before, free: true }));
                  }}
                />
                <span
                  id={`${freeId}-unit`}
                  className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-muted-foreground"
                >
                  people
                </span>
              </div>
              <p
                id={`${freeId}-help`}
                className={cn(
                  "text-[13px]",
                  freeError ? "font-semibold text-destructive" : "text-muted-foreground",
                )}
              >
                {freeError ??
                  "A team this size or smaller pays nothing. One more person and everyone is on Team."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            <p className="max-w-sm text-sm text-pretty text-muted-foreground">{hint}</p>
            <div className="flex gap-2.5">
              {dirty ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11"
                  disabled={update.isPending}
                  onClick={() => {
                    setPrice(dollarsFieldValue(stored.teamPriceCents));
                    setFree(String(stored.freeUpTo));
                    setTouched({ price: false, free: false });
                    edited();
                  }}
                >
                  Undo changes
                </Button>
              ) : null}
              <Button type="submit" className="h-11" disabled={!canSave}>
                {update.isPending ? "Saving…" : "Save prices"}
              </Button>
            </div>
          </div>
          {failed ? <Notice tone="bad">{failed}</Notice> : null}
        </form>
      </Panel>

      <PricingPreview pricing={shown} />
    </div>
  );
}

/** What a viewer sees: the prices, and who can change them. */
function PricingReadOnly({ stored }: { stored: WebsitePricing }) {
  return (
    <div className="flex flex-wrap items-start gap-6">
      <Panel className="flex min-w-0 flex-[3_1_420px] flex-col gap-5 p-6">
        <div>
          <h2 className="text-[19px] font-semibold">Team plan</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            In US dollars, before sales tax.
          </p>
        </div>
        <dl className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-0.5">
            <dt className="text-[13px] font-semibold text-muted-foreground">
              Price per person, per month
            </dt>
            <dd className="font-display text-3xl font-bold">
              {formatDollars(stored.teamPriceCents)}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-[13px] font-semibold text-muted-foreground">
              Free for up to
            </dt>
            <dd className="font-display text-3xl font-bold">
              {peopleCount(stored.freeUpTo)}
            </dd>
          </div>
        </dl>
        <p className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
          Only managers and super admins can change prices.
        </p>
      </Panel>
      <PricingPreview pricing={stored} />
    </div>
  );
}

/** The website's sentence and three sample bills, in the dark of the site's own pages. */
function PricingPreview({
  pricing,
}: {
  pricing: Pick<WebsitePricing, "teamPriceCents" | "freeUpTo">;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-[2_1_320px] flex-col gap-4 rounded-card bg-[#1a2014] p-6 text-[#e8ece3]"
    >
      <h2
        id={headingId}
        className="text-[13px] font-semibold tracking-[0.08em] text-[#a3ac99] uppercase"
      >
        How the website will read
      </h2>
      <p className="font-display text-2xl leading-snug font-semibold text-balance text-white">
        {sentenceFor(pricing)}
      </p>
      <ul className="flex flex-col">
        {EXAMPLES.map((people) => {
          const isFree = people <= pricing.freeUpTo;
          return (
            <li
              key={people}
              className="flex min-h-12 items-center justify-between gap-3 border-t border-[#2e3427]"
            >
              <span className="flex items-center gap-2.5">
                <span className="min-w-[5.25rem]">{peopleCount(people)}</span>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    isFree
                      ? "bg-[#20414f] text-[#bfe3f2]"
                      : "bg-[#2f4a1b] text-[#c9eda8]",
                  )}
                >
                  {isFree ? "Free plan" : "Team plan"}
                </span>
              </span>
              <span className="font-display text-xl font-bold tabular-nums">
                {formatDollars(isFree ? 0 : people * pricing.teamPriceCents)}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-[13px] text-[#a3ac99]">
        A month, before sales tax: the same sums as the calculator on the pricing page.
      </p>
    </section>
  );
}

function RecentChanges({ history }: { history: ConsolePricing["history"] }) {
  return (
    <Panel className="flex flex-col gap-3.5 px-5 py-4">
      <h2 className="text-[17px] font-semibold">Recent changes</h2>
      {history.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          None yet. Every change to the prices is listed here, with who made it.
        </p>
      ) : (
        <ul className="flex flex-col gap-3.5 text-sm">
          {history.map((event) => (
            <li key={event.id}>
              <p className="text-pretty">{event.summary}</p>
              <p className="text-[13px] text-muted-foreground">
                {event.staffEmail} · {formatRelativeDay(new Date(event.createdAt))}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function sentenceFor(
  pricing: Pick<WebsitePricing, "teamPriceCents" | "freeUpTo">,
): string {
  return `Free for up to ${peopleCount(pricing.freeUpTo)}, then ${formatDollars(pricing.teamPriceCents)} per person per month.`;
}
