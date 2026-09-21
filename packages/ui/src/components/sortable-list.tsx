"use client";

import { useId, type ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { DotsSixVertical } from "@phosphor-icons/react/dist/ssr";

import { cn } from "@corelearn/ui/lib/utils";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

export type SortableItem = { readonly id: string };

export type SortableListProps<TItem extends SortableItem> = {
  items: readonly TItem[];
  onReorder: (items: TItem[]) => void;
  children: (item: TItem, index: number) => ReactNode;
  /** Describes the list for assistive tech, e.g. "Course sections". */
  label: string;
  className?: string;
};

function Row({
  id,
  children,
  handleLabel,
}: {
  id: string;
  children: ReactNode;
  handleLabel: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({
      id,
    });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-2 rounded-card border border-border bg-card",
        isDragging && "z-10 shadow-overlay",
      )}
    >
      <button
        type="button"
        className="cursor-grab rounded-control p-2 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground active:cursor-grabbing"
        aria-label={handleLabel}
        {...attributes}
        {...listeners}
      >
        <DotsSixVertical size={18} weight={ICON_WEIGHT} aria-hidden />
      </button>
      <div className="min-w-0 flex-1 py-2 pr-3">{children}</div>
    </li>
  );
}

/**
 * Drag-to-reorder list, used for sections, units and path steps.
 *
 * The keyboard sensor is not optional here: reordering is the core interaction
 * of the course builder, and a builder you can only use with a mouse is not
 * AA. Space picks an item up, arrows move it, Space drops it — dnd-kit
 * announces each step.
 */
export function SortableList<TItem extends SortableItem>({
  items,
  onReorder,
  children,
  label,
  className,
}: SortableListProps<TItem>) {
  // dnd-kit derives the handles' `aria-describedby` from a module-level
  // counter, which the server process never resets — so SSR emits a different
  // number than the freshly loaded client bundle and hydration mismatches.
  // Passing an explicit id short-circuits that counter; React's useId is stable
  // across both renders.
  const dndId = useId();

  const sensors = useSensors(
    // A small distance threshold so a click on the handle is still a click.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const from = items.findIndex((item) => item.id === active.id);
    const to = items.findIndex((item) => item.id === over.id);
    if (from === -1 || to === -1) return;

    onReorder(arrayMove([...items], from, to));
  }

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
      onDragEnd={onDragEnd}
    >
      <SortableContext
        items={items.map((item) => item.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul className={cn("space-y-2", className)} aria-label={label}>
          {items.map((item, index) => (
            <Row
              key={item.id}
              id={item.id}
              handleLabel={`Reorder item ${String(index + 1)} of ${String(items.length)}`}
            >
              {children(item, index)}
            </Row>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
