"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowLeft, Check, Plus, Trash } from "@phosphor-icons/react/dist/ssr";
import {
  useCertificateTemplates,
  useSaveCertificateTemplate,
  useSession,
  useTenant,
} from "@corelearn/api-client";
import {
  CertificateDesignSchema,
  DEFAULT_CERTIFICATE_DESIGN,
  type CertificateDesign,
  type CertificateTemplateSummary,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import { SettingToggle } from "@corelearn/ui/components/setting-toggle";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { Textarea } from "@corelearn/ui/components/textarea";
import { DEFAULT_BRAND } from "@corelearn/ui/lib/brand";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { HomeError } from "@/features/home/home-error";
import { CertificateSheet } from "@/features/certificates/certificate-sheet";
import { Field, numberProblem, same } from "@/features/admin/config/settings/section";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";

const HEX = /^#[0-9a-fA-F]{6}$/;

const STYLES = [
  { value: "classic", label: "Classic" },
  { value: "modern", label: "Modern" },
  { value: "minimal", label: "Minimal" },
] as const;

const STYLE_HELP: Record<CertificateDesign["style"], string> = {
  classic: "A double border, an ornament under the name, everything centred.",
  modern: "A band of colour across the top and a quiet frame.",
  minimal: "Left-aligned, with a single rule of colour down the side.",
};

type Draft = {
  name: string;
  expires: boolean;
  days: string;
  design: CertificateDesign;
};

function draftFrom(template: CertificateTemplateSummary | null): Draft {
  return {
    name: template?.name ?? "Certificate of completion",
    expires: template?.expiresAfterDays != null,
    days: String(template?.expiresAfterDays ?? 365),
    design: template?.design ?? DEFAULT_CERTIFICATE_DESIGN,
  };
}

/**
 * The certificate template designer: what a template is called, how long its
 * certificates last, and how they look — beside a preview that is the real
 * certificate component, filled with a sample.
 *
 * A design rather than free-placed boxes (DECISIONS 198): style, colour, every
 * line of wording, up to two signatures, and what is shown. Whatever is chosen
 * still comes out balanced, on screen and on paper.
 */
export function CertificateDesigner({ templateId }: { templateId: string | null }) {
  const templates = useCertificateTemplates();

  if (templateId === null) return <DesignerForm template={null} />;

  if (templates.isPending) {
    return (
      <div className="space-y-4" aria-busy>
        <Skeleton className="h-9 w-1/3" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
          <Skeleton className="h-[32rem] rounded-card" />
          <Skeleton className="aspect-[297/210] rounded-card" />
        </div>
      </div>
    );
  }

  const template = templates.data?.find((t) => t.id === templateId);
  if (templates.error || !template) {
    return (
      <HomeError
        error={templates.error ?? new Error("That template is not here any more.")}
        onRetry={() => void templates.refetch()}
        title="This template could not load"
      />
    );
  }

  return <DesignerForm key={template.id} template={template} />;
}

function DesignerForm({ template }: { template: CertificateTemplateSummary | null }) {
  const router = useRouter();
  const save = useSaveCertificateTemplate();
  const session = useSession();
  const tenant = useTenant();

  const [initial, setInitial] = useState(() => draftFrom(template));
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(false);

  const dirty = !same(draft, initial) || template === null;
  useUnsavedChangesWarning(dirty && template !== null);

  const design = draft.design;
  function setDesign(patch: Partial<CertificateDesign>) {
    setSaved(false);
    setDraft((d) => ({ ...d, design: { ...d.design, ...patch } }));
  }

  const daysProblem = draft.expires ? numberProblem(draft.days, 1, 3650) : null;
  const nameProblem = draft.name.trim() === "" ? "Give the template a name." : null;
  const accentProblem =
    design.accentColor !== null && !HEX.test(design.accentColor)
      ? "A six-digit colour code, like #4a7a25."
      : null;
  const designCheck = CertificateDesignSchema.safeParse(design);
  const designProblems = designCheck.success
    ? {}
    : designCheck.error.flatten().fieldErrors;
  const signatoryProblem = designCheck.success
    ? null
    : (designCheck.error.issues.find((issue) => issue.path[0] === "signatories")
        ?.message ?? null);

  const valid =
    nameProblem === null &&
    daysProblem === null &&
    accentProblem === null &&
    designCheck.success;

  async function submit() {
    if (!valid || save.isPending) return;
    const result = await save.mutateAsync({
      templateId: template?.id ?? null,
      input: {
        name: draft.name.trim(),
        expiresAfterDays: draft.expires ? Number(draft.days) : null,
        design: designCheck.success ? designCheck.data : design,
      },
    });
    if (template === null) {
      router.replace(`/admin/certificates/templates/${result.id}` as never);
      return;
    }
    const next = draftFrom(result);
    setInitial(next);
    setDraft(next);
    setSaved(true);
  }

  const sampleName = session.data
    ? `${session.data.user.firstName} ${session.data.user.lastName}`
    : "Alex Morgan";

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit().catch(() => {
          // Shown below, from save.error.
        });
      }}
    >
      <PageHeader
        title={template ? template.name : "New certificate template"}
        description="How its certificates look and what they say. The preview is exactly what people get."
        above={
          <Button variant="ghost" size="sm" asChild className="-ml-3">
            <Link href="/admin/certificates">
              <ArrowLeft weight={ICON_WEIGHT} />
              Certificates
            </Link>
          </Button>
        }
        actions={
          <>
            <p
              aria-live="polite"
              className="flex items-center gap-1.5 text-sm text-muted-foreground"
            >
              {save.error ? (
                <span role="alert" className="text-destructive">
                  {save.error.message} Nothing was saved.
                </span>
              ) : saved && !dirty ? (
                <>
                  <Check
                    weight={ICON_WEIGHT}
                    aria-hidden
                    className="text-primary-strong"
                  />
                  Saved
                </>
              ) : dirty && template !== null ? (
                "Unsaved changes"
              ) : null}
            </p>
            {dirty && template !== null ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDraft(initial);
                  save.reset();
                }}
              >
                Discard
              </Button>
            ) : null}
            <Button type="submit" disabled={!dirty || !valid || save.isPending}>
              {save.isPending ? "Saving…" : template ? "Save changes" : "Create template"}
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-6 pt-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        {/* The preview comes first on a phone, where the form is long. */}
        <div className="order-first lg:sticky lg:top-20 lg:order-last">
          <CertificateSheet
            certificate={{
              learnerName: sampleName,
              title: "Workplace safety essentials",
              issuedAt: new Date().toISOString(),
              verificationCode: "AB12-CD34",
            }}
            organizationName={tenant.data?.name ?? ""}
            design={design}
            className="shadow-sm"
          />
          <p className="pt-3 text-center text-sm text-muted-foreground">
            A sample, with your name and an example course.
          </p>
        </div>

        <div className="space-y-6">
          <Panel title="Template">
            <Field
              id="template-name"
              label="Name"
              error={nameProblem}
              help="Only administrators see this, when choosing what a course awards."
            >
              <Input
                id="template-name"
                value={draft.name}
                aria-invalid={nameProblem !== null}
                onChange={(event) => {
                  setSaved(false);
                  setDraft((d) => ({ ...d, name: event.target.value }));
                }}
              />
            </Field>

            <div className="space-y-3">
              <SettingToggle
                id="template-expires"
                label="Certificates from this expire"
                description="For things that need renewing, like a licence. Already-issued certificates keep the expiry they were issued with."
                checked={draft.expires}
                className="py-0"
                onChange={(expires) => {
                  setSaved(false);
                  setDraft((d) => ({ ...d, expires }));
                }}
              />
              {draft.expires ? (
                <div className="flex items-center gap-2">
                  <Label htmlFor="template-days" className="sr-only">
                    Days until it expires
                  </Label>
                  <Input
                    id="template-days"
                    inputMode="numeric"
                    className="w-24 tabular-nums"
                    value={draft.days}
                    aria-invalid={daysProblem !== null}
                    onChange={(event) => {
                      setSaved(false);
                      const days = event.target.value.replace(/[^0-9]/g, "");
                      setDraft((d) => ({ ...d, days }));
                    }}
                  />
                  <span className="text-sm text-muted-foreground">
                    days after it is issued
                  </span>
                </div>
              ) : null}
              {daysProblem ? (
                <p role="alert" className="text-sm text-destructive">
                  {daysProblem}
                </p>
              ) : null}
            </div>
          </Panel>

          <Panel title="Look">
            <div>
              <p aria-hidden className="pb-2 text-sm font-medium">
                Style
              </p>
              <SegmentedControl
                label="Style"
                options={STYLES}
                value={design.style}
                onValueChange={(style) => {
                  setDesign({ style });
                }}
              />
              <p className="pt-1.5 text-sm text-pretty text-muted-foreground">
                {STYLE_HELP[design.style]}
              </p>
            </div>

            <div className="space-y-3">
              <SettingToggle
                id="accent-brand"
                label="Use the brand colour"
                description="Follows your brand colour under Settings, and changes when it does."
                checked={design.accentColor === null}
                className="py-0"
                onChange={(useBrand) => {
                  setDesign({
                    accentColor: useBrand
                      ? null
                      : (tenant.data?.brandColor ?? DEFAULT_BRAND),
                  });
                }}
              />
              {design.accentColor !== null ? (
                <div>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      aria-label="Colour picker"
                      value={
                        HEX.test(design.accentColor)
                          ? design.accentColor
                          : (tenant.data?.brandColor ?? DEFAULT_BRAND)
                      }
                      className="size-10 shrink-0 cursor-pointer rounded-control border border-border bg-transparent p-0.5"
                      onChange={(event) => {
                        setDesign({ accentColor: event.target.value });
                      }}
                    />
                    <Label htmlFor="accent-colour" className="sr-only">
                      Certificate colour
                    </Label>
                    <Input
                      id="accent-colour"
                      value={design.accentColor}
                      className="max-w-36 font-mono"
                      aria-invalid={accentProblem !== null}
                      onChange={(event) => {
                        setDesign({ accentColor: event.target.value.trim() });
                      }}
                    />
                  </div>
                  {accentProblem ? (
                    <p role="alert" className="pt-1.5 text-sm text-destructive">
                      {accentProblem}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Panel>

          <Panel title="Wording">
            <Field
              id="design-heading"
              label="Heading"
              error={designProblems.heading?.[0] ?? null}
              help="Across the top, in capitals."
            >
              <Input
                id="design-heading"
                value={design.heading}
                onChange={(event) => {
                  setDesign({ heading: event.target.value });
                }}
              />
            </Field>
            <Field
              id="design-intro"
              label="Before the name"
              error={designProblems.intro?.[0] ?? null}
              help="Leave it blank to have none."
            >
              <Input
                id="design-intro"
                value={design.intro}
                onChange={(event) => {
                  setDesign({ intro: event.target.value });
                }}
              />
            </Field>
            <Field
              id="design-completion"
              label="Before the course"
              error={designProblems.completion?.[0] ?? null}
              help="Leave it blank to have none."
            >
              <Input
                id="design-completion"
                value={design.completion}
                onChange={(event) => {
                  setDesign({ completion: event.target.value });
                }}
              />
            </Field>
            <Field
              id="design-closing"
              label="Closing line"
              error={designProblems.closing?.[0] ?? null}
              help="Optional. What it qualifies them for, or who accredits it."
            >
              <Textarea
                id="design-closing"
                rows={2}
                value={design.closing}
                placeholder="Recognised for the purposes of the site induction policy."
                onChange={(event) => {
                  setDesign({ closing: event.target.value });
                }}
              />
            </Field>
          </Panel>

          <Panel
            title="Signatures"
            description="A name over a line, with their role beneath. Up to two."
          >
            {design.signatories.map((signatory, index) => (
              <fieldset
                // Two at most, edited in place; position is their identity.
                key={index}
                className="grid gap-3 rounded-control border border-border p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
              >
                <legend className="sr-only">Signature {index + 1}</legend>
                <div>
                  <Label htmlFor={`signatory-${String(index)}-name`}>Name</Label>
                  <Input
                    id={`signatory-${String(index)}-name`}
                    className="mt-2"
                    value={signatory.name}
                    placeholder="Sam Rivera"
                    onChange={(event) => {
                      setDesign({
                        signatories: design.signatories.map((s, i) =>
                          i === index ? { ...s, name: event.target.value } : s,
                        ),
                      });
                    }}
                  />
                </div>
                <div>
                  <Label htmlFor={`signatory-${String(index)}-role`}>Role</Label>
                  <Input
                    id={`signatory-${String(index)}-role`}
                    className="mt-2"
                    value={signatory.role}
                    placeholder="Head of Training"
                    onChange={(event) => {
                      setDesign({
                        signatories: design.signatories.map((s, i) =>
                          i === index ? { ...s, role: event.target.value } : s,
                        ),
                      });
                    }}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove signature ${String(index + 1)}`}
                  onClick={() => {
                    setDesign({
                      signatories: design.signatories.filter((_, i) => i !== index),
                    });
                  }}
                >
                  <Trash weight={ICON_WEIGHT} aria-hidden />
                </Button>
              </fieldset>
            ))}
            {signatoryProblem ? (
              <p role="alert" className="text-sm text-destructive">
                {signatoryProblem}
              </p>
            ) : null}
            {design.signatories.length < 2 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setDesign({
                    signatories: [...design.signatories, { name: "", role: "" }],
                  });
                }}
              >
                <Plus weight={ICON_WEIGHT} aria-hidden />
                Add a signature
              </Button>
            ) : null}
          </Panel>

          <Panel title="Shown on it">
            <div className="divide-y divide-border">
              <SettingToggle
                id="show-logo"
                label="Your logo"
                description="The one under Settings, Branding."
                checked={design.showLogo}
                onChange={(showLogo) => {
                  setDesign({ showLogo });
                }}
              />
              <SettingToggle
                id="show-issuer"
                label="Who issued it"
                description="Your organisation's name, beside the date."
                checked={design.showIssuer}
                onChange={(showIssuer) => {
                  setDesign({ showIssuer });
                }}
              />
              <SettingToggle
                id="show-code"
                label="Verification code"
                description="Anyone can check a certificate is real with it. Off, the certificate can still be checked from its link, but not from a printed copy."
                checked={design.showVerificationCode}
                onChange={(showVerificationCode) => {
                  setDesign({ showVerificationCode });
                }}
              />
            </div>
          </Panel>
        </div>
      </div>
    </form>
  );
}

function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-card border border-border bg-card p-5">
      <h2 className="font-display text-lg">{title}</h2>
      {description ? (
        <p className="pt-1 text-sm text-pretty text-muted-foreground">{description}</p>
      ) : null}
      <div className="space-y-5 pt-4">{children}</div>
    </section>
  );
}
