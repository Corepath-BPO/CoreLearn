"use client";

import { useId, useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type DraggableAttributes,
  type DraggableSyntheticListeners,
  type UniqueIdentifier,
} from "@dnd-kit/core";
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

export type SortableGroup<TItem extends { readonly id: string }> = {
  readonly id: string;
  readonly items: readonly TItem[];
};

export type SortableGroupsProps<TItem extends { readonly id: string }> = {
  groups: readonly SortableGroup<TItem>[];
  /** Fired once, on drop, with the groups' new order. */
  onReorderGroups: (groupIds: string[]) => void;
  /**
   * Fired once, on drop, with the group an item now belongs to and the full
   * order of that group. A move between groups and a reorder inside one are
   * the same event, because they are the same edit.
   */
  onMoveItems: (groupId: string, itemIds: string[]) => void;
  renderGroupHeader: (groupId: string, handle: ReactNode) => ReactNode;
  renderGroupBody?: (groupId: string) => ReactNode;
  renderItem: (item: TItem, handle: ReactNode) => ReactNode;
  renderEmptyGroup?: (groupId: string) => ReactNode;
  /** Describes the whole thing for assistive tech, e.g. "Course outline". */
  label: string;
  className?: string;
};

function Handle({
  attributes,
  listeners,
  label,
}: {
  attributes: DraggableAttributes;
  listeners: DraggableSyntheticListeners;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      // Faint until the row is pointed at or the handle has focus: a list this
      // dense with a solid handle on every row reads as handles, not lessons.
      // Never fully hidden, because a touch screen has no hover to reveal it.
      className="cursor-grab rounded-control p-1 text-muted-foreground opacity-50 transition-[color,background-color,opacity] duration-150 group-hover/sortable:opacity-100 hover:bg-muted hover:text-foreground focus-visible:opacity-100 active:cursor-grabbing"
      {...attributes}
      {...listeners}
    >
      <DotsSixVertical size={16} weight={ICON_WEIGHT} aria-hidden />
    </button>
  );
}

function SortableItemRow<TItem extends { readonly id: string }>({
  item,
  groupId,
  position,
  total,
  render,
}: {
  item: TItem;
  groupId: string;
  position: number;
  total: number;
  render: (item: TItem, handle: ReactNode) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id, data: { kind: "item", groupId } });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("group/sortable", isDragging && "opacity-40")}
    >
      {render(
        item,
        <Handle
          attributes={attributes}
          listeners={listeners}
          label={`Reorder lesson ${String(position)} of ${String(total)}`}
        />,
      )}
    </li>
  );
}

function SortableGroupCard<TItem extends { readonly id: string }>({
  group,
  position,
  total,
  renderGroupHeader,
  renderGroupBody,
  renderItem,
  renderEmptyGroup,
}: {
  group: SortableGroup<TItem>;
  position: number;
  total: number;
  renderGroupHeader: (groupId: string, handle: ReactNode) => ReactNode;
  renderGroupBody?: (groupId: string) => ReactNode;
  renderItem: (item: TItem, handle: ReactNode) => ReactNode;
  renderEmptyGroup?: (groupId: string) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: group.id, data: { kind: "group" } });

  // A separate droppable over the group itself, so an empty group is still a
  // target — with no items there is no sortable to collide with.
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `group-drop-${group.id}`,
    data: { kind: "group-drop", groupId: group.id },
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "rounded-control border",
        isDragging
          ? "z-10 border-primary bg-card opacity-60 shadow-overlay"
          : "border-transparent",
        isOver && "border-primary",
      )}
    >
      <div className="group/sortable">
        {renderGroupHeader(
          group.id,
          <Handle
            attributes={attributes}
            listeners={listeners}
            label={`Reorder section ${String(position)} of ${String(total)}`}
          />,
        )}
      </div>

      <div ref={setDropRef} className="pb-1">
        <SortableContext
          items={group.items.map((item) => item.id)}
          strategy={verticalListSortingStrategy}
        >
          {group.items.length === 0 ? (
            (renderEmptyGroup?.(group.id) ?? null)
          ) : (
            <ul className="space-y-0.5">
              {group.items.map((item, index) => (
                <SortableItemRow
                  key={item.id}
                  item={item}
                  groupId={group.id}
                  position={index + 1}
                  total={group.items.length}
                  render={renderItem}
                />
              ))}
            </ul>
          )}
        </SortableContext>

        {renderGroupBody?.(group.id) ?? null}
      </div>
    </li>
  );
}

/**
 * Two levels of drag-to-reorder: groups, and items inside and between them.
 *
 * The arrangement shown during a drag is local state seeded on drag start and
 * updated on drag over, so an item visibly lands in the section it is heading
 * for rather than snapping there after the round trip. It is cleared once the
 * caller's mutation settles, at which point the server's answer takes over.
 *
 * Keyboard reordering works inside a group — dnd-kit's coordinate getter has
 * no concept of a neighbouring container — so a caller must also offer a
 * "move to section" control. Drag is the fast path, not the only one.
 */
export function SortableGroups<TItem extends { readonly id: string }>({
  groups,
  onReorderGroups,
  onMoveItems,
  renderGroupHeader,
  renderGroupBody,
  renderItem,
  renderEmptyGroup,
  label,
  className,
}: SortableGroupsProps<TItem>) {
  const dndId = useId();
  const [dragging, setDragging] = useState<readonly SortableGroup<TItem>[] | null>(null);
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null);

  const shown = dragging ?? groups;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function groupOf(itemId: UniqueIdentifier): SortableGroup<TItem> | undefined {
    return shown.find((group) => group.items.some((item) => item.id === itemId));
  }

  function groupIdFromOver(over: DragOverEvent["over"]): string | undefined {
    if (!over) return undefined;
    const data = over.data.current;
    if (data?.kind === "group-drop") return data.groupId as string;
    if (data?.kind === "group") return String(over.id);
    return groupOf(over.id)?.id;
  }

  function onDragStart(event: DragStartEvent) {
    setActiveId(event.active.id);
    setDragging(groups);
  }

  function onDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over || active.data.current?.kind !== "item") return;

    const fromGroup = groupOf(active.id);
    const toGroupId = groupIdFromOver(over);
    if (!fromGroup || !toGroupId || fromGroup.id === toGroupId) return;

    const moving = fromGroup.items.find((item) => item.id === active.id);
    if (!moving) return;

    setDragging((current) =>
      (current ?? groups).map((group) => {
        if (group.id === fromGroup.id) {
          return { ...group, items: group.items.filter((i) => i.id !== active.id) };
        }
        if (group.id !== toGroupId) return group;

        // Drop above the item being hovered, or at the end when the hover is
        // the section itself rather than one of its rows.
        const overIndex = group.items.findIndex((item) => item.id === over.id);
        const at = overIndex === -1 ? group.items.length : overIndex;
        const next = [...group.items];
        next.splice(at, 0, moving);
        return { ...group, items: next };
      }),
    );
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveId(null);

    if (!over) {
      setDragging(null);
      return;
    }

    if (active.data.current?.kind === "group") {
      const from = shown.findIndex((group) => group.id === active.id);
      const to = shown.findIndex((group) => group.id === over.id);
      setDragging(null);
      if (from === -1 || to === -1 || from === to) return;
      onReorderGroups(arrayMove([...shown], from, to).map((group) => group.id));
      return;
    }

    const group = groupOf(active.id);
    if (!group) {
      setDragging(null);
      return;
    }

    const from = group.items.findIndex((item) => item.id === active.id);
    const to = group.items.findIndex((item) => item.id === over.id);
    const ordered =
      from === -1 || to === -1 ? [...group.items] : arrayMove([...group.items], from, to);

    const originalGroup = groups.find((g) => g.items.some((i) => i.id === active.id));
    const sameGroup = originalGroup?.id === group.id;
    const unchanged =
      sameGroup &&
      ordered.map((item) => item.id).join() ===
        (originalGroup?.items.map((item) => item.id).join() ?? "");

    if (unchanged) {
      setDragging(null);
      return;
    }

    onMoveItems(
      group.id,
      ordered.map((item) => item.id),
    );
    setDragging(null);
  }

  const total = shown.length;

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={closestCorners}
      accessibility={{
        announcements: {
          onDragStart: ({ active }) => `Picked up ${describe(shown, active.id)}.`,
          onDragOver: ({ active, over }) =>
            over && over.id !== active.id
              ? `Over ${describe(shown, over.id)}.`
              : undefined,
          onDragEnd: ({ over }) =>
            over ? `Dropped at ${describe(shown, over.id)}.` : "Dropped where it was.",
          onDragCancel: () => "Cancelled. Nothing moved.",
        },
        screenReaderInstructions: {
          draggable: `${label}. Press space on a handle to pick an item up, the up and down arrows to move it within its section, and space again to drop it. To move a lesson to another section, use the lesson's menu.`,
        },
      }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null);
        setDragging(null);
      }}
    >
      <SortableContext
        items={shown.map((group) => group.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul className={cn("space-y-3", className)} aria-label={label}>
          {shown.map((group, index) => (
            <SortableGroupCard
              key={group.id}
              group={group}
              position={index + 1}
              total={total}
              renderGroupHeader={renderGroupHeader}
              {...(renderGroupBody ? { renderGroupBody } : {})}
              renderItem={renderItem}
              {...(renderEmptyGroup ? { renderEmptyGroup } : {})}
            />
          ))}
        </ul>
      </SortableContext>

      {/* The overlay is what follows the cursor; the row underneath fades. */}
      <DragOverlay>
        {activeId === null ? null : (
          <div className="rounded-control border border-primary bg-card px-3 py-2 text-sm shadow-overlay">
            {describe(shown, activeId)}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

/** Position-based description, because ids are not words. */
function describe<TItem extends { readonly id: string }>(
  groups: readonly SortableGroup<TItem>[],
  id: UniqueIdentifier,
): string {
  const groupIndex = groups.findIndex((group) => group.id === id);
  if (groupIndex !== -1) {
    return `section ${String(groupIndex + 1)} of ${String(groups.length)}`;
  }

  for (const [index, group] of groups.entries()) {
    const itemIndex = group.items.findIndex((item) => item.id === id);
    if (itemIndex !== -1) {
      return `lesson ${String(itemIndex + 1)} of ${String(group.items.length)} in section ${String(index + 1)}`;
    }
  }
  return "item";
}
