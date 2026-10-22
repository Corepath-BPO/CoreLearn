"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ApiClientError, useLogin, useMockConfig } from "@corelearn/api-client";
import { LoginRequestSchema, type LoginRequest } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@corelearn/ui/components/form";
import { Input } from "@corelearn/ui/components/input";
import { Separator } from "@corelearn/ui/components/separator";

import { FormError } from "@/components/auth/form-error";
import { SsoButtons } from "@/components/auth/sso-buttons";
import { safeReturnPath } from "@/lib/sign-in-redirect";

export function LoginForm() {
  const router = useRouter();
  // Set by the proxy when it sent somebody here from a page they asked for.
  const next = useSearchParams().get("next");
  const login = useLogin();
  // Null when the app is running against the real API.
  const onMockData = useMockConfig() !== null;

  const form = useForm<LoginRequest>({
    resolver: zodResolver(LoginRequestSchema),
    defaultValues: { email: "", password: "" },
  });

  function onSubmit(values: LoginRequest) {
    login.mutate(values, {
      onSuccess: () => {
        // A checked string rather than a typed route: it came from the
        // address bar, and safeReturnPath is what makes it a path of ours.
        router.push(safeReturnPath(next) as Route);
      },
      onError: (error) => {
        // Field errors belong on the field; everything else goes to the banner.
        if (error instanceof ApiClientError && error.fieldErrors) {
          for (const [field, messages] of Object.entries(error.fieldErrors)) {
            form.setError(field as keyof LoginRequest, {
              message: messages[0] ?? "Check this field",
            });
          }
        }
      },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl">Sign in</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Use the email address your organization set you up with.
        </p>
      </div>

      <SsoButtons />

      <div className="flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="text-xs text-muted-foreground">or</span>
        <Separator className="flex-1" />
      </div>

      <Form {...form}>
        <form
          onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
          className="space-y-4"
          noValidate
        >
          <FormError error={login.error} />

          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    autoComplete="email"
                    placeholder="you@northwind.example"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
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

          <Button type="submit" className="w-full" disabled={login.isPending}>
            {login.isPending ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </Form>

      {/*
        Only while the app is running on mock data.

        The note used to be unconditional, and it went on telling people any
        password would work after the real API landed — which is the kind of
        stale instruction that costs somebody ten minutes before they stop
        believing the screen. `useMockConfig` returns null when a real client
        is supplied, which is exactly the question being asked.
      */}
      <p className="text-center text-sm text-muted-foreground">
        New to CoreLearn?{" "}
        <Link href="/signup" className="font-medium text-primary-strong hover:underline">
          Create an organisation
        </Link>
      </p>

      {onMockData ? (
        <p className="text-center text-xs text-muted-foreground">
          This is running on mock data: any password works, and the account you land on
          comes from the persona in the dev toolbar.
        </p>
      ) : null}
    </div>
  );
}
