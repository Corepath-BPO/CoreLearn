"use client";

import { useState } from "react";
import { Eye, EyeSlash } from "@phosphor-icons/react/dist/ssr";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@corelearn/ui/components/form";
import { Input } from "@corelearn/ui/components/input";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

/**
 * The new-password pair, shared by reset and accept-invite.
 *
 * One reveal toggle drives both fields: a confirm field you cannot see is the
 * main reason people fail this form twice. The toggle is a real button with a
 * changing accessible name, not an icon that silently flips state.
 */
export function PasswordFields<TValues extends FieldValues>({
  form,
  passwordName,
  confirmName,
  label = "Password",
  className,
}: {
  form: UseFormReturn<TValues>;
  passwordName: Path<TValues>;
  confirmName: Path<TValues>;
  label?: string;
  className?: string;
}) {
  const [revealed, setRevealed] = useState(false);

  return (
    <div className={cn("space-y-4", className)}>
      <FormField
        control={form.control}
        name={passwordName}
        render={({ field }) => (
          <FormItem>
            <FormLabel>{label}</FormLabel>
            <div className="relative">
              <FormControl>
                <Input
                  type={revealed ? "text" : "password"}
                  autoComplete="new-password"
                  className="pr-10"
                  {...field}
                />
              </FormControl>
              <button
                type="button"
                onClick={() => {
                  setRevealed((previous) => !previous);
                }}
                aria-label={revealed ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-control p-1.5 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
              >
                {revealed ? (
                  <EyeSlash size={16} weight={ICON_WEIGHT} aria-hidden />
                ) : (
                  <Eye size={16} weight={ICON_WEIGHT} aria-hidden />
                )}
              </button>
            </div>
            <FormDescription>At least 12 characters.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name={confirmName}
        render={({ field }) => (
          <FormItem>
            <FormLabel>Confirm {label.toLowerCase()}</FormLabel>
            <FormControl>
              <Input
                type={revealed ? "text" : "password"}
                autoComplete="new-password"
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}
