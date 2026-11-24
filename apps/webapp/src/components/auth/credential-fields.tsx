"use client";

import Link from "next/link";
import type { Control } from "react-hook-form";
import type { LoginRequest } from "@corelearn/contracts";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@corelearn/ui/components/form";
import { Input } from "@corelearn/ui/components/input";

/**
 * Email and password, as both sign-in forms ask for them: the one at an
 * organisation's address and the bare domain's front door.
 */
export function CredentialFields({ control }: { control: Control<LoginRequest> }) {
  return (
    <>
      <FormField
        control={control}
        name="email"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Email</FormLabel>
            <FormControl>
              <Input
                type="email"
                autoComplete="email"
                placeholder="you@yourcompany.com"
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="password"
        render={({ field }) => (
          <FormItem>
            <div className="flex items-baseline justify-between gap-2">
              <FormLabel>Password</FormLabel>
              <Link
                href="/forgot-password"
                className="text-xs text-primary-strong underline-offset-4 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <FormControl>
              <Input type="password" autoComplete="current-password" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}
