"use client";

import { createContext, useContext } from "react";

/**
 * Where a dialog is drawn, when that is not the end of the page.
 *
 * While an element is in full screen the browser draws it and nothing else, so
 * a dialog added to the end of `<body>` is open and nowhere to be seen. The
 * lesson player puts its full-screen element here, and dialogs opened from a
 * lesson go inside it. Null, the default, is the end of the page.
 */
export const PortalContainerContext = createContext<HTMLElement | null>(null);

export function usePortalContainer(): HTMLElement | null {
  return useContext(PortalContainerContext);
}
