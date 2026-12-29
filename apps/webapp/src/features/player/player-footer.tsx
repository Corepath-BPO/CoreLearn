"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

/**
 * The player's footer bar, which a lesson can take over.
 *
 * A quiz has its own Back and Check or Next, and two rows of buttons that
 * both say Next would leave the learner guessing which one moves them on
 * (plan COR-5 P7). So while a quiz is running, its buttons go in the
 * footer and the player's go away. Leaving is still the ✕ and Contents in
 * the header.
 */

type Slot = {
  element: HTMLElement | null;
  /** Says the footer is taken; the returned function gives it back. */
  claim: () => () => void;
};

const PlayerFooterContext = createContext<Slot | null>(null);

/** For the player: where a lesson's footer goes, and whether one is there. */
export function usePlayerFooterSlot() {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [claims, setClaims] = useState(0);
  const slot = useMemo<Slot>(
    () => ({
      element,
      claim: () => {
        setClaims((count) => count + 1);
        return () => {
          setClaims((count) => count - 1);
        };
      },
    }),
    [element],
  );
  return { slot, setElement, taken: claims > 0 };
}

export function PlayerFooterProvider({
  slot,
  children,
}: {
  slot: Slot;
  children: ReactNode;
}) {
  return (
    <PlayerFooterContext.Provider value={slot}>{children}</PlayerFooterContext.Provider>
  );
}

/**
 * Previous on the left, where the learner is in the middle, the way on at the
 * right, as the player's own footer has them. On a phone the middle takes a
 * row of its own above the buttons. Outside the player it sits in the page.
 */
export function PlayerFooterBar({
  left,
  status,
  right,
}: {
  left: ReactNode;
  status: ReactNode;
  right: ReactNode;
}) {
  const slot = useContext(PlayerFooterContext);
  const claim = slot?.claim;
  useEffect(() => claim?.(), [claim]);

  const bar = (
    <footer className="sticky bottom-0 z-20 border-t border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-300 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-3 sm:min-h-19 sm:flex-nowrap sm:px-6">
        {left}
        <div className="order-first flex basis-full flex-col items-center gap-1 text-center text-sm sm:order-none sm:basis-auto">
          {status}
        </div>
        {right}
      </div>
    </footer>
  );

  return slot?.element ? createPortal(bar, slot.element) : bar;
}
