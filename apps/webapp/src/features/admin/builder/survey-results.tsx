"use client";

import { useSurveyResults } from "@corelearn/api-client";
import { fullName, type SurveyQuestionResult } from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { formatShortDate } from "@corelearn/ui/lib/format";

import { HomeError } from "@/features/home/home-error";

function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

/** A labelled bar: the share of answers, with the count beside it. */
function Bar({ label, count, of }: { label: string; count: number; of: number }) {
  const share = percent(count, of);
  return (
    <li className="grid grid-cols-[minmax(0,12rem)_1fr_auto] items-center gap-3 text-sm">
      <span className="truncate">{label}</span>
      <span
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`${String(share)}%`}
      >
        <span
          className="block h-full rounded-full bg-primary"
          style={{ width: `${String(share)}%` }}
        />
      </span>
      <span className="w-20 text-right text-muted-foreground tabular-nums">
        {count} · {share}%
      </span>
    </li>
  );
}

function QuestionResult({
  result,
  index,
}: {
  result: SurveyQuestionResult;
  index: number;
}) {
  return (
    <section className="space-y-3 rounded-card border border-border bg-card p-5">
      <div>
        <h3 className="font-medium text-pretty">
          {String(index + 1)}. {result.prompt}
        </h3>
        <p className="pt-0.5 text-xs text-muted-foreground">
          {result.answered === 1 ? "1 answer" : `${String(result.answered)} answers`}
        </p>
      </div>

      {result.type === "SINGLE" || result.type === "MULTIPLE" ? (
        <ul className="space-y-2">
          {result.options.map((option) => (
            <Bar
              key={option.optionId}
              label={option.text}
              count={option.count}
              of={result.answered}
            />
          ))}
        </ul>
      ) : null}

      {result.type === "RATING" ? (
        <>
          <p className="text-sm">
            <span className="font-display text-2xl tabular-nums">
              {result.average === null ? "—" : result.average.toFixed(1)}
            </span>{" "}
            <span className="text-muted-foreground">average, out of 5</span>
          </p>
          <ul className="space-y-2">
            {result.counts.map((count, at) => (
              <Bar
                key={at}
                label={
                  at === 0
                    ? `1 — ${result.lowLabel}`
                    : at === 4
                      ? `5 — ${result.highLabel}`
                      : String(at + 1)
                }
                count={count}
                of={result.answered}
              />
            ))}
          </ul>
        </>
      ) : null}

      {result.type === "TEXT" ? (
        result.answers.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nobody has written anything yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {result.answers.map((answer, at) => (
              <li key={at} className="rounded-control bg-muted px-3 py-2 text-sm">
                <p className="text-pretty whitespace-pre-wrap">{answer.text}</p>
                <p className="pt-1 text-xs text-muted-foreground">
                  {answer.by ? `${fullName(answer.by)} · ` : ""}
                  {formatShortDate(new Date(answer.submittedAt))}
                </p>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </section>
  );
}

/**
 * A survey's answers, as totals: bars for the choices and ratings, the
 * written answers in full. Names only when the survey is not anonymous.
 * DECISIONS 217.
 */
export function SurveyResults({ unitId }: { unitId: string }) {
  const results = useSurveyResults(unitId);

  if (results.isPending) {
    return (
      <div className="space-y-4" aria-busy>
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-40 w-full rounded-card" />
      </div>
    );
  }

  if (results.error || !results.data) {
    return (
      <HomeError
        error={results.error ?? new Error("The results are not here.")}
        onRetry={() => void results.refetch()}
        title="The results could not load"
      />
    );
  }

  const data = results.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm">
          <span className="font-medium tabular-nums">{data.responseCount}</span>{" "}
          {data.responseCount === 1 ? "response" : "responses"}
        </p>
        <Badge variant="outline">{data.anonymous ? "Anonymous" : "Named"}</Badge>
      </div>

      {data.responseCount === 0 ? (
        <p className="rounded-card border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Nobody has answered yet. Results appear here as people send theirs in.
        </p>
      ) : (
        data.questions.map((result, index) => (
          <QuestionResult key={result.questionId} result={result} index={index} />
        ))
      )}

      {data.respondents && data.respondents.length > 0 ? (
        <section className="rounded-card border border-border bg-card p-5">
          <h3 className="pb-2 font-medium">Who has answered</h3>
          <ul className="divide-y divide-border text-sm">
            {data.respondents.map((respondent) => (
              <li
                key={`${respondent.user.id}-${respondent.submittedAt}`}
                className="flex justify-between gap-3 py-2"
              >
                <span>{fullName(respondent.user)}</span>
                <span className="text-muted-foreground tabular-nums">
                  {formatShortDate(new Date(respondent.submittedAt))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
