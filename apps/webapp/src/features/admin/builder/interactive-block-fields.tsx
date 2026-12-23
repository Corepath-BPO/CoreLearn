"use client";

import { Plus, Trash } from "@phosphor-icons/react/dist/ssr";
import {
  FILE_RULES,
  toId,
  type ChartBlock,
  type FlashcardsBlock,
  type LabelledGraphicBlock,
  type PageImage,
  type ProcessBlock,
  type TabsBlock,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { RichTextEditor } from "@corelearn/ui/components/rich-text-editor";
import { Textarea } from "@corelearn/ui/components/textarea";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { newId } from "@/features/admin/builder/block-id";
import { UploadButton } from "@/features/files/upload-button";
import { describeRules } from "@/lib/check-upload";
import { starterField } from "@/features/admin/builder/starter-field";

/*
 * The fields of the interactive blocks (decision 214): flashcards, tabs, a
 * process, a labelled graphic and a chart. Each edits its block as a whole
 * and hands it back, as the page editor's other fields do.
 */

/** A picture that may or may not be there: add one, describe it, or take it away. */
function OptionalPicture({
  id,
  image,
  onChange,
}: {
  id: string;
  image: PageImage | null;
  onChange: (next: PageImage | null) => void;
}) {
  if (image === null) {
    return (
      <UploadButton
        id={`${id}-upload`}
        label="Add a picture"
        params={{ purpose: "LESSON_IMAGE" }}
        rules={FILE_RULES.LESSON_IMAGE}
        onUploaded={(file) => {
          onChange({ url: file.url, alt: "", caption: null });
        }}
      >
        Add a picture
      </UploadButton>
    );
  }

  return (
    <div className="flex flex-wrap items-start gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded file, served by the API rather than next/image */}
      <img
        src={image.url}
        alt=""
        className="aspect-video w-32 rounded-control border border-border bg-muted object-cover"
      />
      <div className="min-w-48 flex-1 space-y-2">
        <div>
          <Label htmlFor={`${id}-alt`}>What the picture shows</Label>
          <Input
            id={`${id}-alt`}
            value={image.alt}
            className="mt-1.5"
            aria-invalid={image.alt.trim() === ""}
            onChange={(event) => {
              onChange({ ...image, alt: event.target.value });
            }}
          />
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-ml-3 text-destructive hover:text-destructive"
          onClick={() => {
            onChange(null);
          }}
        >
          <Trash weight={ICON_WEIGHT} aria-hidden />
          Remove the picture
        </Button>
      </div>
    </div>
  );
}

/** A remove button for one entry of a list that must keep at least one. */
function RemoveEntry({
  label,
  disabled,
  onRemove,
}: {
  label: string;
  disabled: boolean;
  onRemove: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      disabled={disabled}
      className="text-destructive hover:text-destructive"
      onClick={onRemove}
    >
      <Trash weight={ICON_WEIGHT} />
    </Button>
  );
}

function AddEntry({ children, onAdd }: { children: React.ReactNode; onAdd: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onAdd}>
      <Plus weight={ICON_WEIGHT} aria-hidden />
      {children}
    </Button>
  );
}

export function FlashcardsFields({
  block,
  idPrefix,
  onChange,
}: {
  block: FlashcardsBlock;
  idPrefix: string;
  onChange: (next: FlashcardsBlock) => void;
}) {
  type Card = FlashcardsBlock["cards"][number];

  function setCard(index: number, next: Card) {
    onChange({
      ...block,
      cards: block.cards.map((card, at) => (at === index ? next : card)),
    });
  }

  return (
    <div className="space-y-4">
      {block.cards.map((card, index) => (
        <fieldset
          key={card.id}
          className="space-y-3 rounded-control border border-border p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <legend className="text-sm font-medium">Card {index + 1}</legend>
            <RemoveEntry
              label={`Remove card ${String(index + 1)}`}
              disabled={block.cards.length === 1}
              onRemove={() => {
                onChange({
                  ...block,
                  cards: block.cards.filter((_card, at) => at !== index),
                });
              }}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {(["front", "back"] as const).map((side) => {
              const sideId = `${idPrefix}-card-${card.id}-${side}`;
              return (
                <div key={side} className="space-y-2">
                  <Label htmlFor={sideId}>{side === "front" ? "Front" : "Back"}</Label>
                  <Textarea
                    id={sideId}
                    rows={2}
                    {...starterField(card[side].text)}
                    onChange={(event) => {
                      setCard(index, {
                        ...card,
                        [side]: { ...card[side], text: event.target.value },
                      });
                    }}
                  />
                  <OptionalPicture
                    id={sideId}
                    image={card[side].image}
                    onChange={(image) => {
                      setCard(index, { ...card, [side]: { ...card[side], image } });
                    }}
                  />
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}
      <AddEntry
        onAdd={() => {
          onChange({
            ...block,
            cards: [
              ...block.cards,
              {
                id: toId(newId()),
                front: { text: "Another word", image: null },
                back: { text: "What it means", image: null },
              },
            ],
          });
        }}
      >
        Add a card
      </AddEntry>
    </div>
  );
}

export function TabsFields({
  block,
  idPrefix,
  onChange,
}: {
  block: TabsBlock;
  idPrefix: string;
  onChange: (next: TabsBlock) => void;
}) {
  type Item = TabsBlock["items"][number];
  const noun = block.layout === "TABS" ? "tab" : "section";

  function setItem(index: number, next: Item) {
    onChange({
      ...block,
      items: block.items.map((item, at) => (at === index ? next : item)),
    });
  }

  return (
    <div className="space-y-4">
      {block.items.map((item, index) => {
        const itemId = `${idPrefix}-item-${item.id}`;
        return (
          <fieldset
            key={item.id}
            className="space-y-3 rounded-control border border-border p-3"
          >
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Label htmlFor={`${itemId}-title`}>
                  {noun === "tab" ? "Tab" : "Section"} {index + 1}
                </Label>
                <Input
                  id={`${itemId}-title`}
                  value={item.title}
                  className="mt-1.5"
                  onChange={(event) => {
                    setItem(index, { ...item, title: event.target.value });
                  }}
                />
              </div>
              <RemoveEntry
                label={`Remove ${noun} ${String(index + 1)}`}
                disabled={block.items.length === 1}
                onRemove={() => {
                  onChange({
                    ...block,
                    items: block.items.filter((_item, at) => at !== index),
                  });
                }}
              />
            </div>
            <RichTextEditor
              label={`What is under ${item.title || `${noun} ${String(index + 1)}`}`}
              content={item.html}
              placeholder="What goes here."
              onChange={(html) => {
                setItem(index, { ...item, html });
              }}
            />
            <OptionalPicture
              id={itemId}
              image={item.image}
              onChange={(image) => {
                setItem(index, { ...item, image });
              }}
            />
          </fieldset>
        );
      })}
      <AddEntry
        onAdd={() => {
          onChange({
            ...block,
            items: [
              ...block.items,
              {
                id: toId(newId()),
                title: "Another",
                html: "<p>What goes here.</p>",
                image: null,
              },
            ],
          });
        }}
      >
        Add a {noun}
      </AddEntry>
    </div>
  );
}

export function ProcessFields({
  block,
  idPrefix,
  onChange,
}: {
  block: ProcessBlock;
  idPrefix: string;
  onChange: (next: ProcessBlock) => void;
}) {
  type Step = ProcessBlock["steps"][number];

  function setStep(index: number, next: Step) {
    onChange({
      ...block,
      steps: block.steps.map((step, at) => (at === index ? next : step)),
    });
  }

  return (
    <div className="space-y-4">
      <fieldset className="space-y-3 rounded-control border border-border p-3">
        <legend className="text-sm font-medium">Introduction</legend>
        <div>
          <Label htmlFor={`${idPrefix}-intro-title`}>Heading</Label>
          <Input
            id={`${idPrefix}-intro-title`}
            value={block.intro.title}
            className="mt-1.5"
            onChange={(event) => {
              onChange({
                ...block,
                intro: { ...block.intro, title: event.target.value },
              });
            }}
          />
        </div>
        <RichTextEditor
          label="Introduction"
          content={block.intro.html}
          placeholder="What the steps add up to."
          onChange={(html) => {
            onChange({ ...block, intro: { ...block.intro, html } });
          }}
        />
      </fieldset>

      {block.steps.map((step, index) => {
        const stepId = `${idPrefix}-step-${step.id}`;
        return (
          <fieldset
            key={step.id}
            className="space-y-3 rounded-control border border-border p-3"
          >
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Label htmlFor={`${stepId}-title`}>Step {index + 1}</Label>
                <Input
                  id={`${stepId}-title`}
                  value={step.title}
                  className="mt-1.5"
                  onChange={(event) => {
                    setStep(index, { ...step, title: event.target.value });
                  }}
                />
              </div>
              <RemoveEntry
                label={`Remove step ${String(index + 1)}`}
                disabled={block.steps.length === 1}
                onRemove={() => {
                  onChange({
                    ...block,
                    steps: block.steps.filter((_step, at) => at !== index),
                  });
                }}
              />
            </div>
            <RichTextEditor
              label={`Step ${String(index + 1)}`}
              content={step.html}
              placeholder="What happens at this step."
              onChange={(html) => {
                setStep(index, { ...step, html });
              }}
            />
            <OptionalPicture
              id={stepId}
              image={step.image}
              onChange={(image) => {
                setStep(index, { ...step, image });
              }}
            />
          </fieldset>
        );
      })}
      <AddEntry
        onAdd={() => {
          onChange({
            ...block,
            steps: [
              ...block.steps,
              {
                id: toId(newId()),
                title: `Step ${String(block.steps.length + 1)}`,
                html: "<p>What happens at this step.</p>",
                image: null,
              },
            ],
          });
        }}
      >
        Add a step
      </AddEntry>
    </div>
  );
}

/**
 * The picture, with its markers where learners will see them. Clicking the
 * picture puts a new marker there; the numbers beside each marker's label
 * move it exactly.
 */
export function LabelledGraphicFields({
  block,
  idPrefix,
  onChange,
}: {
  block: LabelledGraphicBlock;
  idPrefix: string;
  onChange: (next: LabelledGraphicBlock) => void;
}) {
  type Marker = LabelledGraphicBlock["markers"][number];

  function setMarker(index: number, next: Marker) {
    onChange({
      ...block,
      markers: block.markers.map((marker, at) => (at === index ? next : marker)),
    });
  }

  const clamp = (value: number) => Math.min(100, Math.max(0, Math.round(value)));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <UploadButton
          id={`${idPrefix}-graphic`}
          label="Upload the picture"
          params={{ purpose: "LESSON_IMAGE" }}
          rules={FILE_RULES.LESSON_IMAGE}
          onUploaded={(file) => {
            onChange({ ...block, image: { ...block.image, url: file.url } });
          }}
        >
          Upload the picture
        </UploadButton>
        <p className="text-sm text-muted-foreground">
          {describeRules(FILE_RULES.LESSON_IMAGE)}.
        </p>
      </div>

      <div>
        <Label htmlFor={`${idPrefix}-graphic-alt`}>What the picture shows</Label>
        <Input
          id={`${idPrefix}-graphic-alt`}
          {...starterField(block.image.alt)}
          className="mt-1.5"
          aria-invalid={block.image.alt.trim() === ""}
          onChange={(event) => {
            onChange({ ...block, image: { ...block.image, alt: event.target.value } });
          }}
        />
      </div>

      <div>
        <p className="pb-1.5 text-sm font-medium">Markers</p>
        <p className="pb-2 text-sm text-muted-foreground">
          Click the picture to put a marker there.
        </p>
        <div className="relative max-w-2xl">
          {/* The picture is only a target for placing markers; each marker
              also has number fields, so nobody needs a pointer to do it. */}
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- an uploaded file; placing by click has a keyboard twin in the fields below */}
          <img
            src={block.image.url}
            alt=""
            className="w-full cursor-crosshair rounded-control border border-border"
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              onChange({
                ...block,
                markers: [
                  ...block.markers,
                  {
                    id: toId(newId()),
                    x: clamp(((event.clientX - box.left) / box.width) * 100),
                    y: clamp(((event.clientY - box.top) / box.height) * 100),
                    title: `Marker ${String(block.markers.length + 1)}`,
                    text: "",
                  },
                ],
              });
            }}
          />
          {block.markers.map((marker, index) => (
            <span
              key={marker.id}
              aria-hidden
              style={{ left: `${String(marker.x)}%`, top: `${String(marker.y)}%` }}
              className="pointer-events-none absolute flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-primary text-sm font-medium text-primary-foreground"
            >
              {index + 1}
            </span>
          ))}
        </div>
      </div>

      {block.markers.map((marker, index) => {
        const markerId = `${idPrefix}-marker-${marker.id}`;
        return (
          <fieldset
            key={marker.id}
            className="space-y-3 rounded-control border border-border p-3"
          >
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Label htmlFor={`${markerId}-title`}>Marker {index + 1}</Label>
                <Input
                  id={`${markerId}-title`}
                  value={marker.title}
                  className="mt-1.5"
                  onChange={(event) => {
                    setMarker(index, { ...marker, title: event.target.value });
                  }}
                />
              </div>
              <div className="w-20">
                <Label
                  htmlFor={`${markerId}-x`}
                  className="text-xs text-muted-foreground"
                >
                  Across %
                </Label>
                <Input
                  id={`${markerId}-x`}
                  type="number"
                  min={0}
                  max={100}
                  value={marker.x}
                  className="mt-1.5"
                  onChange={(event) => {
                    setMarker(index, {
                      ...marker,
                      x: clamp(Number(event.target.value) || 0),
                    });
                  }}
                />
              </div>
              <div className="w-20">
                <Label
                  htmlFor={`${markerId}-y`}
                  className="text-xs text-muted-foreground"
                >
                  Down %
                </Label>
                <Input
                  id={`${markerId}-y`}
                  type="number"
                  min={0}
                  max={100}
                  value={marker.y}
                  className="mt-1.5"
                  onChange={(event) => {
                    setMarker(index, {
                      ...marker,
                      y: clamp(Number(event.target.value) || 0),
                    });
                  }}
                />
              </div>
              <RemoveEntry
                label={`Remove marker ${String(index + 1)}`}
                disabled={block.markers.length === 1}
                onRemove={() => {
                  onChange({
                    ...block,
                    markers: block.markers.filter((_marker, at) => at !== index),
                  });
                }}
              />
            </div>
            <div>
              <Label htmlFor={`${markerId}-text`}>What it says</Label>
              <Textarea
                id={`${markerId}-text`}
                rows={2}
                value={marker.text}
                className="mt-1.5"
                onChange={(event) => {
                  setMarker(index, { ...marker, text: event.target.value });
                }}
              />
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

export function ChartFields({
  block,
  idPrefix,
  onChange,
}: {
  block: ChartBlock;
  idPrefix: string;
  onChange: (next: ChartBlock) => void;
}) {
  type Row = ChartBlock["rows"][number];

  function setRow(index: number, next: Row) {
    onChange({
      ...block,
      rows: block.rows.map((row, at) => (at === index ? next : row)),
    });
  }

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor={`${idPrefix}-chart-title`}>Title</Label>
        <Input
          id={`${idPrefix}-chart-title`}
          value={block.title}
          className="mt-1.5"
          placeholder="Optional"
          onChange={(event) => {
            onChange({ ...block, title: event.target.value });
          }}
        />
      </div>

      <table className="w-full max-w-lg text-sm">
        <thead>
          <tr className="text-left">
            <th scope="col" className="pb-1.5 font-medium">
              Label
            </th>
            <th scope="col" className="w-32 pb-1.5 font-medium">
              Value
            </th>
            <th scope="col" className="w-10">
              <span className="sr-only">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, index) => (
            <tr key={index}>
              <td className="py-1 pr-2">
                <Input
                  aria-label={`Label ${String(index + 1)}`}
                  value={row.label}
                  onChange={(event) => {
                    setRow(index, { ...row, label: event.target.value });
                  }}
                />
              </td>
              <td className="py-1 pr-2">
                <Input
                  aria-label={`Value ${String(index + 1)}`}
                  type="number"
                  value={row.value}
                  onChange={(event) => {
                    setRow(index, { ...row, value: Number(event.target.value) || 0 });
                  }}
                />
              </td>
              <td className="py-1">
                <RemoveEntry
                  label={`Remove row ${String(index + 1)}`}
                  disabled={block.rows.length === 1}
                  onRemove={() => {
                    onChange({
                      ...block,
                      rows: block.rows.filter((_row, at) => at !== index),
                    });
                  }}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <AddEntry
        onAdd={() => {
          onChange({ ...block, rows: [...block.rows, { label: "Another", value: 10 }] });
        }}
      >
        Add a row
      </AddEntry>
    </div>
  );
}
