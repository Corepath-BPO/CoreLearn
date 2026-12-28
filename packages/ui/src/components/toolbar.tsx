"use client";

import type * as React from "react";
import { Toolbar as ToolbarPrimitive } from "radix-ui";

/**
 * A row of buttons that is one Tab stop: Left and Right move along it, Home
 * and End go to its ends, and Tab leaves it. That is what `role="toolbar"`
 * tells a screen-reader user to expect. Every button in it has to be a
 * `ToolbarButton`, which is what the arrow keys move between.
 */
function Toolbar({ ...props }: React.ComponentProps<typeof ToolbarPrimitive.Root>) {
  return <ToolbarPrimitive.Root data-slot="toolbar" {...props} />;
}

function ToolbarButton({
  ...props
}: React.ComponentProps<typeof ToolbarPrimitive.Button>) {
  return <ToolbarPrimitive.Button data-slot="toolbar-button" {...props} />;
}

export { Toolbar, ToolbarButton };
