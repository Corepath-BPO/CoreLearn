"use client";

import {
  CheckCircle as CircleCheckIcon,
  Info as InfoIcon,
  CircleNotch as Loader2Icon,
  XCircle as OctagonXIcon,
  Warning as TriangleAlertIcon,
} from "@phosphor-icons/react/dist/ssr";
import { Toaster as Sonner, type ToasterProps } from "sonner";

import { useDataTheme } from "@corelearn/ui/hooks/use-data-theme";

const Toaster = ({ ...props }: ToasterProps) => {
  // The page's own attribute, not next-themes: nothing provides one, so that
  // hook always said "system" and a toast followed the operating system while
  // the app followed the person who chose.
  const theme = useDataTheme();

  return (
    <Sonner
      theme={theme}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
