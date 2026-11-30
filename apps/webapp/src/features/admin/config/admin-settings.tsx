"use client";

import { useEffect, useState } from "react";
import { useOrganisationSettings, useTenant } from "@corelearn/api-client";

import { PageHeader } from "@corelearn/ui/components/page-header";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { cn } from "@corelearn/ui/lib/utils";

import { FeatureOff } from "@/components/feature-off";
import { HomeError } from "@/features/home/home-error";

import { AccessSection } from "./settings/access-section";
import { BrandingSection } from "./settings/branding-section";
import { DangerZone } from "./settings/danger-zone";
import { EmailSection } from "./settings/email-section";
import { GeneralSection } from "./settings/general-section";
import { LearningSection } from "./settings/learning-section";

/**
 * The organisation's settings, in sections, with a list of them alongside.
 *
 * One page rather than tabs, because an administrator setting a new
 * organisation up goes through it top to bottom, and somebody looking for one
 * setting can see every heading at once. Each section saves on its own. The
 * danger zone is the owner's, and nobody else sees it. See docs/DECISIONS.md
 * 196.
 */
export function AdminSettings() {
  const tenant = useTenant();
  const organisation = useOrganisationSettings();

  if (tenant.isPending || organisation.isPending) {
    return (
      <>
        <PageHeader
          title="Settings"
          description="How the platform works for everybody here."
        />
        <div className="max-w-2xl space-y-6" aria-busy>
          <Skeleton className="h-72 w-full rounded-card" />
          <Skeleton className="h-96 w-full rounded-card" />
        </div>
      </>
    );
  }

  const error = tenant.error ?? organisation.error;
  if (error || !tenant.data || !organisation.data) {
    return (
      <>
        <PageHeader title="Settings" />
        <HomeError
          error={error ?? new Error("The settings are missing.")}
          title="Settings could not load"
          onRetry={() => {
            void tenant.refetch();
            void organisation.refetch();
          }}
        />
      </>
    );
  }

  const sections = [
    { id: "general", label: "General" },
    { id: "branding", label: "Branding" },
    { id: "learning", label: "Learning" },
    { id: "email", label: "Email and reminders" },
    { id: "access", label: "Who can join" },
    { id: "owner", label: "Owner" },
    ...(organisation.data.viewerIsOwner ? [{ id: "danger", label: "Danger zone" }] : []),
  ];

  return (
    <>
      <PageHeader
        title="Settings"
        description={`How the platform works for everybody at ${tenant.data.name}.`}
      />

      <div className="gap-10 lg:grid lg:grid-cols-[12rem_minmax(0,42rem)]">
        <SectionNav sections={sections} />

        <div className="space-y-8">
          <GeneralSection tenant={tenant.data} />
          {tenant.data.features.branding ? (
            <BrandingSection tenant={tenant.data} />
          ) : (
            <div id="branding" className="scroll-mt-24">
              <FeatureOff
                feature="branding"
                audience="administrator"
                still="Your site uses CoreLearn's look for now; the logo and colour you chose are kept."
              />
            </div>
          )}
          <LearningSection tenant={tenant.data} organisation={organisation.data} />
          <EmailSection tenant={tenant.data} organisation={organisation.data} />
          <AccessSection organisation={organisation.data} />
          {organisation.data.viewerIsOwner ? <DangerZone tenant={tenant.data} /> : null}
        </div>
      </div>
    </>
  );
}

/**
 * The sections, as links: down the side on a wide screen, across the top on
 * a narrow one. The one in view is marked, so the list doubles as "where am I".
 */
function SectionNav({ sections }: { sections: { id: string; label: string }[] }) {
  const [active, setActive] = useState(sections[0]?.id ?? "");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting);
        const first = visible.sort(
          (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
        )[0];
        if (first) setActive(first.target.id);
      },
      { rootMargin: "-80px 0px -60% 0px" },
    );
    for (const { id } of sections) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }
    return () => {
      observer.disconnect();
    };
  }, [sections]);

  // Across the top on a phone, the current one could be off the end of the bar.
  useEffect(() => {
    document
      .querySelector(`nav[aria-label="Settings sections"] a[href="#${active}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  return (
    <nav
      aria-label="Settings sections"
      className="sticky top-[4.0625rem] z-10 -mx-4 mb-6 overflow-x-auto border-b border-border bg-background px-4 py-2 sm:-mx-6 sm:px-6 lg:top-24 lg:mx-0 lg:mb-0 lg:self-start lg:overflow-visible lg:border-0 lg:p-0 lg:px-0"
    >
      <ul className="flex gap-1 lg:flex-col">
        {sections.map((section) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              aria-current={active === section.id ? "true" : undefined}
              className={cn(
                "block rounded-control px-3 py-2 text-sm whitespace-nowrap transition-colors duration-150",
                active === section.id
                  ? "bg-primary-soft font-medium text-primary-soft-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {section.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
