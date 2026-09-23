"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowClockwise,
  CaretDown,
  Flask,
  Lightning,
  WarningCircle,
} from "@phosphor-icons/react/dist/ssr";
import {
  PERSONA_LABELS,
  queryKeys,
  useMockConfig,
  type LatencyProfile,
  type Persona,
} from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import { cn } from "@corelearn/ui/lib/utils";

const PERSONAS: Persona[] = ["LEARNER", "NEW_LEARNER", "INSTRUCTOR", "ADMIN"];

const LATENCIES: { value: LatencyProfile; label: string }[] = [
  { value: "fast", label: "Fast" },
  { value: "normal", label: "Normal" },
  { value: "slow", label: "Slow" },
];

/**
 * The mock control panel.
 *
 * Every switch here exists so the four required states of a screen can be
 * reviewed without editing data or code: change who you are, make requests
 * slow enough to actually see the skeletons, break the next one, or empty
 * every list.
 *
 * Rendered only in development, and returns null when there is no mock client
 * — which is what phase 2 looks like.
 */
export function DevToolbar() {
  const [open, setOpen] = useState(false);
  const mock = useMockConfig();
  const queryClient = useQueryClient();

  if (process.env.NODE_ENV === "production") return null;
  if (!mock) return null;

  const { config, setPersona, setLatency, setEmptyMode, failNextRequest } = mock;

  /** Persona and empty mode change what every request returns. */
  async function invalidateEverything() {
    await queryClient.invalidateQueries({ queryKey: queryKeys.all });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
        data-slot="dev-toolbar"
        className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs font-medium shadow-overlay transition-colors duration-150 hover:bg-muted md:bottom-4"
        aria-label="Open the mock data toolbar"
      >
        <Flask size={16} weight="bold" aria-hidden />
        <span>{PERSONA_LABELS[config.persona]}</span>
        {config.emptyMode ? (
          <span className="rounded-full bg-warning-soft px-1.5 py-0.5 text-warning-foreground">
            empty
          </span>
        ) : null}
        {config.latency !== "normal" ? (
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-muted-foreground">
            {config.latency}
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <div
      data-slot="dev-toolbar"
      className="fixed inset-x-4 bottom-20 z-50 rounded-card border border-border bg-card shadow-overlay sm:inset-x-auto sm:left-4 sm:w-80 md:bottom-4"
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Flask size={16} weight="bold" aria-hidden />
          Mock data
        </p>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
          }}
          aria-label="Close the mock data toolbar"
          className="rounded-control p-1 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
        >
          <CaretDown size={16} weight="bold" aria-hidden />
        </button>
      </div>

      <div className="space-y-4 p-3">
        <fieldset>
          <legend className="pb-2 text-xs font-medium text-muted-foreground">
            Signed in as
          </legend>
          <div className="grid grid-cols-2 gap-1.5">
            {PERSONAS.map((persona) => (
              <button
                key={persona}
                type="button"
                onClick={() => {
                  setPersona(persona);
                  void invalidateEverything();
                }}
                aria-pressed={config.persona === persona}
                className={cn(
                  "rounded-control border px-2 py-1.5 text-left text-xs transition-colors duration-150",
                  config.persona === persona
                    ? "border-primary bg-primary-soft text-primary-soft-foreground"
                    : "border-border hover:bg-muted",
                )}
              >
                {PERSONA_LABELS[persona]}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <p className="pb-2 text-xs font-medium text-muted-foreground">Latency</p>
          <SegmentedControl
            size="sm"
            label="Request latency"
            value={config.latency}
            onValueChange={(value) => {
              setLatency(value);
            }}
            options={LATENCIES}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={config.emptyMode}
              onChange={(event) => {
                setEmptyMode(event.target.checked);
                void invalidateEverything();
              }}
              className="size-4 rounded-control border-input"
            />
            Empty mode — every list returns nothing
          </label>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                failNextRequest();
              }}
            >
              <WarningCircle />
              Fail next request
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void invalidateEverything()}>
              <ArrowClockwise />
              Refetch all
            </Button>
          </div>

          {config.failNextRequest ? (
            <p
              className="flex items-center gap-1.5 text-xs text-warning-foreground"
              role="status"
            >
              <Lightning size={12} weight="fill" aria-hidden />
              The next request will fail once, then clear.
            </p>
          ) : null}
        </div>

        <p className="border-t border-border pt-3 text-xs text-muted-foreground">
          Mutations persist for this tab. Close it to get the pristine seed back.
        </p>
      </div>
    </div>
  );
}
