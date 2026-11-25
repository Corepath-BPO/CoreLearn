"use client";

import type { ReactNode } from "react";
import { useTenant } from "@corelearn/api-client";
import {
  CORELEARN_SUPPORT_EMAIL,
  organisationFeatureLabel,
  type OrganisationFeature,
} from "@corelearn/contracts";

/**
 * What stands in for a screen whose feature CoreLearn's staff have switched
 * off for this organisation (docs/DECISIONS.md 263).
 *
 * The menu entry is hidden, so somebody only gets here by an old link or a
 * bookmark; this says why the page is not there rather than leaving them at a
 * screen of failed requests. Administrators are told who to write to. Learners
 * are not asked to do anything about it, because they cannot.
 */
export function FeatureOff({
  feature,
  audience,
  still,
}: {
  feature: OrganisationFeature;
  audience: "administrator" | "learner";
  /** What they can still do, if anything: "You can still read every report here." */
  still?: string;
}) {
  const label = organisationFeatureLabel(feature);

  return (
    <section className="max-w-2xl rounded-card border border-border bg-card p-6">
      <h1 className="font-display text-xl font-bold text-balance">
        {audience === "administrator"
          ? `${label} ${label.endsWith("s") ? "are" : "is"} not part of your plan`
          : `${label} ${label.endsWith("s") ? "are" : "is"} not available here`}
      </h1>
      <p className="mt-2 text-pretty text-muted-foreground">
        {still ? `${still} ` : ""}
        {audience === "administrator" ? (
          <>
            To add {label.toLowerCase()}, write to{" "}
            <a
              href={`mailto:${CORELEARN_SUPPORT_EMAIL}`}
              className="font-semibold text-primary-strong underline-offset-4 hover:underline"
            >
              {CORELEARN_SUPPORT_EMAIL}
            </a>
            .
          </>
        ) : (
          "Your organisation does not use them at the moment."
        )}
      </p>
    </section>
  );
}

/** The screen when its feature is on; the notice when it is off. */
export function FeatureGate({
  feature,
  audience,
  children,
}: {
  feature: OrganisationFeature;
  audience: "administrator" | "learner";
  children: ReactNode;
}) {
  const tenant = useTenant();
  if (tenant.data && !tenant.data.features[feature]) {
    return <FeatureOff feature={feature} audience={audience} />;
  }
  return children;
}
