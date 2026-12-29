"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Plus, Trash } from "@phosphor-icons/react/dist/ssr";
import {
  useCertificateTemplates,
  useSaveCertificateTemplate,
  useSession,
  useTenant,
} from "@corelearn/api-client";
import {
  CERTIFICATE_PAPERS,
  CertificateDesignSchema,
  CertificateNameFontSchema,
  CertificateTitleFontSchema,
  DEFAULT_CERTIFICATE_DESIGN,
  type CertificateDesign,
  type CertificateNameFont,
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
import { cn } from "@corelearn/ui/lib/utils";

import { HomeError } from "@/features/home/home-error";
import { CertificateSheet, FONT_STACKS } from "@/features/certificates/certificate-sheet";
import { Field, numberProblem, same } from "@/features/admin/config/settings/section";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";

const HEX = /^#[0-9a-fA-F]{6}$/;

const NEW_TEMPLATE = "/admin/certificates/templates/new";

const STYLES = [
  { value: "classic", label: "Classic" },
  { value: "modern", label: "Modern" },
  { value: "minimal", label: "Minimal" },
] as const;

/** What each face is called here: by its look, not its font file. */
const FONT_NAMES: Record<CertificateNameFont, string> = {
  brand: "Your brand",
  serif: "Elegant serif",
  garamond: "Book serif",
  engraved: "Engraved",
  geometric: "Clean sans",
  typewriter: "Typewriter",
  script: "Script",
  handwriting: "Handwritten",
};

const ORIENTATIONS = [
  { value: "landscape", label: "Landscape" },
  { value: "portrait", label: "Portrait" },
] as const;

const PATTERNS = [
  { value: "none", label: "None" },
  { value: "dots", label: "Dots" },
  { value: "lines", label: "Lines" },
  { value: "grid", label: "Grid" },
] as const;

const WATERMARK_KINDS = [
  { value: "none", label: "None" },
  { value: "text", label: "Words" },
  { value: "logo", label: "Logo" },
] as const;

const WATERMARK_LAYOUTS = [
  { value: "single", label: "One, in the middle" },
  { value: "tiled", label: "Repeated" },
] as const;

const WATERMARK_COLOURS = [
  { value: "accent", label: "Certificate colour" },
  { value: "ink", label: "Text colour" },
] as const;

/** Quick angles, for the ones people mean by "slanted" and "vertical". */
const ANGLES = [
  { value: 0, label: "Level" },
  { value: 30, label: "Slanted" },
  { value: 45, label: "Diagonal" },
  { value: 90, label: "Upright" },
] as const;

const LOGO_SIZES = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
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
export function CertificateDesigner({
  templateId: given,
}: {
  templateId: string | null;
}) {
  const templates = useCertificateTemplates();
  const pathname = usePathname();
  // A template made on the "new" page takes its own address without leaving it
  // (see DesignerForm), so Back can open that page at a template's address.
  // Read once: the form that made it stays as it is when the address changes.
  const [arrivedAt] = useState(() =>
    pathname === NEW_TEMPLATE ? null : (pathname.split("/").at(-1) ?? null),
  );
  const templateId = given ?? arrivedAt;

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

function DesignerForm({
  template: opened,
}: {
  template: CertificateTemplateSummary | null;
}) {
  const save = useSaveCertificateTemplate();
  const session = useSession();
  const tenant = useTenant();

  // As last stored. A new template is stored from its first save on.
  const [template, setTemplate] = useState(opened);
  const [initial, setInitial] = useState(() => draftFrom(template));
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(false);

  // Whether this form is still the one on the page when its save answers.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const dirty = !same(draft, initial) || template === null;
  useUnsavedChangesWarning(dirty && template !== null);

  const design = draft.design;
  function setDesign(patch: Partial<CertificateDesign>) {
    setSaved(false);
    setDraft((d) => ({ ...d, design: { ...d.design, ...patch } }));
  }
  function setWatermark(patch: Partial<CertificateDesign["watermark"]>) {
    // Merged into the latest draft, not this render's: a slider sends a
    // stream of changes, and each must build on the one before.
    setSaved(false);
    setDraft((d) => ({
      ...d,
      design: { ...d.design, watermark: { ...d.design.watermark, ...patch } },
    }));
  }

  const daysProblem = draft.expires ? numberProblem(draft.days, 1, 3650) : null;
  const nameProblem = draft.name.trim() === "" ? "Give the template a name." : null;
  const accentProblem =
    design.accentColor !== null && !HEX.test(design.accentColor)
      ? "A six-digit colour code, like #4a7a25."
      : null;
  const watermarkTextProblem =
    design.watermark.text.trim().length > 40 ? "Keep it under 40 characters." : null;
  const paperProblem =
    design.backgroundColor !== null && !HEX.test(design.backgroundColor)
      ? "A six-digit colour code, like #fbf7ee."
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
    paperProblem === null &&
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
    if (
      template === null &&
      mounted.current &&
      window.location.pathname === NEW_TEMPLATE
    ) {
      // Its own address, without opening the page again: that would start from
      // the stored copy, and lose what was typed while it was being made.
      // Both checks: Back changes the address before this form has gone, and
      // another new template can be open at the same address after it has.
      window.history.replaceState(null, "", `/admin/certificates/templates/${result.id}`);
    }
    setTemplate(result);
    const next = draftFrom(result);
    setInitial(next);
    // Unless more was changed while it was saving, which is still to save.
    setDraft((now) => (now === draft ? next : now));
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
                disabled={save.isPending}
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
            className={cn(
              "shadow-sm",
              // A portrait sheet as wide as the column is taller than the
              // window; held to the window's height, it can be seen whole.
              design.orientation === "portrait" &&
                "mx-auto lg:max-w-[calc((100dvh-12rem)*210/297)]",
            )}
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

            <div>
              <p aria-hidden className="pb-2 text-sm font-medium">
                Page
              </p>
              <SegmentedControl
                label="Page orientation"
                options={ORIENTATIONS}
                value={design.orientation}
                onValueChange={(orientation) => {
                  setDesign({ orientation });
                }}
              />
            </div>

            <fieldset>
              <legend className="pb-2 text-sm font-medium">Paper</legend>
              <div className="flex flex-wrap items-center gap-2">
                <Swatch
                  label="Follow light or dark theme"
                  checked={design.backgroundColor === null}
                  onSelect={() => {
                    setDesign({ backgroundColor: null });
                  }}
                />
                {CERTIFICATE_PAPERS.map((paper) => (
                  <Swatch
                    key={paper.color}
                    label={paper.name}
                    color={paper.color}
                    checked={design.backgroundColor?.toLowerCase() === paper.color}
                    onSelect={() => {
                      setDesign({ backgroundColor: paper.color });
                    }}
                  />
                ))}
                <label className="flex items-center gap-2 pl-1 text-sm text-muted-foreground">
                  <input
                    type="color"
                    aria-label="Any other paper colour"
                    value={
                      design.backgroundColor !== null && HEX.test(design.backgroundColor)
                        ? design.backgroundColor
                        : (CERTIFICATE_PAPERS[0]?.color ?? DEFAULT_BRAND)
                    }
                    className="size-8 shrink-0 cursor-pointer rounded-control border border-border bg-transparent p-0.5"
                    onChange={(event) => {
                      setDesign({ backgroundColor: event.target.value });
                    }}
                  />
                  Any colour
                </label>
              </div>
              <p className="pt-1.5 text-sm text-pretty text-muted-foreground">
                The text turns dark or light to suit it, so it always reads.
              </p>
              {paperProblem ? (
                <p role="alert" className="pt-1.5 text-sm text-destructive">
                  {paperProblem}
                </p>
              ) : null}
            </fieldset>

            <div>
              <p aria-hidden className="pb-2 text-sm font-medium">
                Pattern
              </p>
              <SegmentedControl
                label="Background pattern"
                options={PATTERNS}
                value={design.pattern}
                onValueChange={(pattern) => {
                  setDesign({ pattern });
                }}
              />
              <p className="pt-1.5 text-sm text-pretty text-muted-foreground">
                Faint, in the certificate&rsquo;s colour, behind everything.
              </p>
            </div>
          </Panel>

          <Panel title="Typefaces">
            <FontChoice
              legend="Heading and course"
              name="title-font"
              options={CertificateTitleFontSchema.options}
              value={design.titleFont}
              sample="Workplace safety"
              onChange={(titleFont) => {
                setDesign({ titleFont });
              }}
            />
            <FontChoice
              legend="Their name"
              name="name-font"
              options={CertificateNameFontSchema.options}
              value={design.nameFont}
              sample={sampleName}
              onChange={(nameFont) => {
                setDesign({ nameFont });
              }}
            />
            <p className="-mt-2 text-sm text-pretty text-muted-foreground">
              Signatures are set in the name&rsquo;s typeface too.
            </p>
          </Panel>

          <Panel
            title="Watermark"
            description="A faint mark across the paper, behind everything else."
          >
            <div>
              <p aria-hidden className="pb-2 text-sm font-medium">
                Mark
              </p>
              <SegmentedControl
                label="Watermark"
                options={WATERMARK_KINDS}
                value={design.watermark.kind}
                onValueChange={(kind) => {
                  setWatermark({ kind });
                }}
              />
            </div>

            {design.watermark.kind !== "none" ? (
              <>
                {design.watermark.kind === "text" ? (
                  <Field
                    id="watermark-text"
                    label="Words"
                    error={watermarkTextProblem}
                    help="Leave it blank to use your organisation's name. ORIGINAL, SAMPLE or CONFIDENTIAL work too."
                  >
                    <Input
                      id="watermark-text"
                      value={design.watermark.text}
                      placeholder={tenant.data?.name ?? ""}
                      onChange={(event) => {
                        setWatermark({ text: event.target.value });
                      }}
                    />
                  </Field>
                ) : (
                  <p className="text-sm text-pretty text-muted-foreground">
                    Your logo from Settings, Branding, in its own colours.
                  </p>
                )}

                <RangeField
                  id="watermark-size"
                  label="Size"
                  value={design.watermark.size}
                  min={4}
                  max={40}
                  display={`${String(design.watermark.size)}`}
                  onChange={(size) => {
                    setWatermark({ size });
                  }}
                />
                <RangeField
                  id="watermark-opacity"
                  label="Opacity"
                  value={design.watermark.opacity}
                  min={2}
                  max={40}
                  display={`${String(design.watermark.opacity)}%`}
                  onChange={(opacity) => {
                    setWatermark({ opacity });
                  }}
                />
                <div className="space-y-2">
                  <RangeField
                    id="watermark-angle"
                    label="Angle"
                    value={design.watermark.angle}
                    min={-90}
                    max={90}
                    display={`${String(design.watermark.angle)}°`}
                    onChange={(angle) => {
                      setWatermark({ angle });
                    }}
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {ANGLES.map((angle) => (
                      <Button
                        key={angle.value}
                        type="button"
                        size="sm"
                        variant={
                          design.watermark.angle === angle.value ? "secondary" : "ghost"
                        }
                        aria-pressed={design.watermark.angle === angle.value}
                        onClick={() => {
                          setWatermark({ angle: angle.value });
                        }}
                      >
                        {angle.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p aria-hidden className="pb-2 text-sm font-medium">
                      Layout
                    </p>
                    <SegmentedControl
                      label="Watermark layout"
                      size="sm"
                      options={WATERMARK_LAYOUTS}
                      value={design.watermark.layout}
                      onValueChange={(layout) => {
                        setWatermark({ layout });
                      }}
                    />
                  </div>
                  {design.watermark.kind === "text" ? (
                    <div>
                      <p aria-hidden className="pb-2 text-sm font-medium">
                        Colour
                      </p>
                      <SegmentedControl
                        label="Watermark colour"
                        size="sm"
                        options={WATERMARK_COLOURS}
                        value={design.watermark.color}
                        onValueChange={(color) => {
                          setWatermark({ color });
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              </>
            ) : null}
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
              {design.showLogo ? (
                <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <p aria-hidden className="text-sm">
                    Logo size
                  </p>
                  <SegmentedControl
                    label="Logo size"
                    size="sm"
                    options={LOGO_SIZES}
                    value={design.logoSize}
                    onValueChange={(logoSize) => {
                      setDesign({ logoSize });
                    }}
                  />
                </div>
              ) : null}
              <SettingToggle
                id="show-seal"
                label="A seal"
                description="A rosette in the certificate's colour, low on the right."
                checked={design.showSeal}
                onChange={(showSeal) => {
                  setDesign({ showSeal });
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

/** One paper: a colour to pick, or the theme's own when it has none. */
function Swatch({
  label,
  color,
  checked,
  onSelect,
}: {
  label: string;
  color?: string;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <label
      title={label}
      className={cn(
        "relative flex size-8 cursor-pointer items-center justify-center rounded-full border border-border",
        "has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
        checked && "ring-2 ring-primary ring-offset-2 ring-offset-card",
        // The theme's paper, drawn half light and half dark.
        color === undefined &&
          "bg-[linear-gradient(135deg,var(--card)_50%,var(--foreground)_50%)]",
      )}
      style={color === undefined ? undefined : { backgroundColor: color }}
    >
      <input
        type="radio"
        name="paper"
        className="sr-only"
        checked={checked}
        onChange={onSelect}
        aria-label={label}
      />
    </label>
  );
}

/** A set of typefaces, each shown in itself. */
function FontChoice<TFont extends CertificateNameFont>({
  legend,
  name,
  options,
  value,
  sample,
  onChange,
}: {
  legend: string;
  name: string;
  options: readonly TFont[];
  value: TFont;
  sample: string;
  onChange: (next: TFont) => void;
}) {
  return (
    <fieldset>
      <legend className="pb-2 text-sm font-medium">{legend}</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map((font) => (
          <label
            key={font}
            className={cn(
              "flex cursor-pointer flex-col gap-0.5 rounded-control border border-border px-3 py-2 transition-colors",
              "hover:border-input has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
              value === font && "border-primary bg-primary-soft/40",
            )}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === font}
              onChange={() => {
                onChange(font);
              }}
            />
            <span
              className="truncate text-lg leading-snug"
              style={{ fontFamily: FONT_STACKS[font] }}
            >
              {sample}
            </span>
            <span className="text-xs text-muted-foreground">{FONT_NAMES[font]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A slider with its value beside it, for a number that is easier felt than typed. */
function RangeField({
  id,
  label,
  value,
  min,
  max,
  display,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  /** What the value reads as: "12%", "30°". */
  display: string;
  onChange: (next: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 pb-1.5">
        <Label htmlFor={id}>{label}</Label>
        <span className="text-sm text-muted-foreground tabular-nums">{display}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        aria-valuetext={display}
        className="w-full cursor-pointer accent-[var(--primary)]"
        onChange={(event) => {
          onChange(Number(event.target.value));
        }}
      />
    </div>
  );
}
