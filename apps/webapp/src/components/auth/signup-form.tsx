"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckCircle, EnvelopeSimple, Warning } from "@phosphor-icons/react/dist/ssr";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { ApiClientError, useSignup, useSlugAvailability } from "@corelearn/api-client";
import {
  SignupRequestSchema,
  slugProblem,
  suggestSlug,
  type SignupRequest,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@corelearn/ui/components/form";
import { Input } from "@corelearn/ui/components/input";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { FormError } from "@/components/auth/form-error";
import { PasswordFields } from "@/components/auth/password-fields";

/**
 * Creating an organisation: who it is, where it lives, and who runs it.
 *
 * The address follows the organisation's name until somebody edits it, and is
 * checked as they type — a taken address is the one refusal worth knowing
 * about before pressing the button. Pressing it sends an email rather than
 * creating anything; the link in it does that. See docs/DECISIONS.md 194.
 */
export function SignupForm() {
  const signup = useSignup();
  const [addressEdited, setAddressEdited] = useState(false);
  const suffix = useAddressSuffix();

  const form = useForm<SignupRequest>({
    resolver: zodResolver(SignupRequestSchema),
    defaultValues: {
      organisationName: "",
      slug: "",
      firstName: "",
      lastName: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const slug = useWatch({ control: form.control, name: "slug" });
  const checked = useDebounced(slug, 350);
  const shapeProblem = checked.length > 0 ? slugProblem(checked) : null;
  const availability = useSlugAvailability(shapeProblem === null ? checked : "");

  function onSubmit(values: SignupRequest) {
    signup.mutate(values, {
      onError: (error) => {
        if (error instanceof ApiClientError && error.fieldErrors) {
          for (const [field, messages] of Object.entries(error.fieldErrors)) {
            form.setError(field as keyof SignupRequest, {
              message: messages[0] ?? "Check this field",
            });
          }
        }
      },
    });
  }

  if (signup.data) {
    return (
      <div className="space-y-5 text-center">
        <EnvelopeSimple
          size={40}
          weight={ICON_WEIGHT}
          aria-hidden
          className="mx-auto text-primary-strong"
        />
        <div>
          <h2 className="font-display text-xl">Check your email</h2>
          <p className="mt-2 text-sm text-pretty text-muted-foreground">
            We sent a link to{" "}
            <span className="font-medium text-foreground">{signup.data.email}</span>. Open
            it to confirm your request for {form.getValues("organisationName")} — it works
            for 24 hours. We review each request, and email you when it is ready.
          </p>
        </div>
        <Button
          variant="outline"
          className="w-full"
          onClick={() => {
            signup.reset();
          }}
        >
          Use a different email
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl">Create your organisation</h2>
        <p className="mt-1.5 text-sm text-pretty text-muted-foreground">
          You will be its administrator, and invite everybody else.
        </p>
      </div>

      <Form {...form}>
        <form
          onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
          className="space-y-4"
          noValidate
        >
          <FormError error={signup.error} />

          <FormField
            control={form.control}
            name="organisationName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Organisation name</FormLabel>
                <FormControl>
                  <Input
                    autoComplete="organization"
                    {...field}
                    onChange={(event) => {
                      field.onChange(event);
                      if (!addressEdited) {
                        form.setValue("slug", suggestSlug(event.target.value), {
                          shouldValidate: form.formState.isSubmitted,
                        });
                      }
                    }}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="slug"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Address</FormLabel>
                {/*
                  The control wraps the input itself, not the box around it,
                  so the label and the field's messages are the input's.
                */}
                <div className="flex items-center rounded-control border border-input bg-background focus-within:ring-2 focus-within:ring-ring">
                  <FormControl>
                    <Input
                      className="border-0 bg-transparent font-mono shadow-none focus-visible:ring-0"
                      autoCapitalize="none"
                      spellCheck={false}
                      {...field}
                      onChange={(event) => {
                        setAddressEdited(true);
                        field.onChange(event.target.value.toLowerCase());
                      }}
                    />
                  </FormControl>
                  <span
                    aria-hidden
                    className="shrink-0 pr-3 font-mono text-sm text-muted-foreground"
                  >
                    .{suffix}
                  </span>
                </div>
                <AddressStatus
                  slug={checked}
                  shapeProblem={shapeProblem}
                  checking={availability.isFetching || checked !== slug}
                  available={availability.data?.available ?? null}
                  reason={availability.data?.reason ?? null}
                />
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="firstName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Your first name</FormLabel>
                  <FormControl>
                    <Input autoComplete="given-name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="lastName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Last name</FormLabel>
                  <FormControl>
                    <Input autoComplete="family-name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Work email</FormLabel>
                <FormControl>
                  <Input type="email" autoComplete="email" {...field} />
                </FormControl>
                <FormDescription>
                  We send a link here to confirm it is yours.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <PasswordFields
            form={form}
            passwordName="password"
            confirmName="confirmPassword"
          />

          <Button type="submit" className="w-full" disabled={signup.isPending}>
            {signup.isPending ? "Sending the link…" : "Create organisation"}
          </Button>
        </form>
      </Form>

      <p className="text-center text-sm text-muted-foreground">
        Already have one?{" "}
        <Link href="/login" className="font-medium text-primary-strong hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

/** What is known about the address so far, said in words, and announced. */
function AddressStatus({
  slug,
  shapeProblem,
  checking,
  available,
  reason,
}: {
  slug: string;
  shapeProblem: string | null;
  checking: boolean;
  available: boolean | null;
  reason: string | null;
}) {
  let content: React.ReactNode = null;

  if (slug.length === 0) {
    content = (
      <span className="text-muted-foreground">Where your people will sign in.</span>
    );
  } else if (shapeProblem !== null) {
    content = <Status tone="bad">{shapeProblem}</Status>;
  } else if (checking || available === null) {
    content = <span className="text-muted-foreground">Checking…</span>;
  } else if (available) {
    content = <Status tone="good">That address is free.</Status>;
  } else {
    content = <Status tone="bad">{reason ?? "That address cannot be used."}</Status>;
  }

  return (
    <p aria-live="polite" className="text-sm">
      {content}
    </p>
  );
}

function Status({ tone, children }: { tone: "good" | "bad"; children: React.ReactNode }) {
  const Icon = tone === "good" ? CheckCircle : Warning;
  return (
    <span
      className={`inline-flex items-center gap-1.5 ${tone === "good" ? "text-primary-strong" : "text-destructive"}`}
    >
      <Icon size={16} weight={ICON_WEIGHT} aria-hidden />
      {children}
    </span>
  );
}

/**
 * What follows the address: `corelearn.app` from `app.corelearn.app`, and
 * `localhost:3001` locally. The server renders the production domain, since
 * it cannot know which host the page will be opened on; the browser reads
 * its own location as it hydrates. The production image is built with
 * NEXT_PUBLIC_APP_BASE_DOMAIN, so the first paint names the real domain
 * rather than a placeholder that changes under the reader's eyes.
 */
function useAddressSuffix(): string {
  return useSyncExternalStore(neverChanges, addressSuffix, () => SERVER_ADDRESS_SUFFIX);
}

const SERVER_ADDRESS_SUFFIX = process.env.NEXT_PUBLIC_APP_BASE_DOMAIN ?? "corelearn.app";

const neverChanges = () => () => undefined;

function addressSuffix(): string {
  const { hostname, port } = window.location;
  const labels = hostname.split(".");
  const domain =
    hostname === "localhost" || hostname.endsWith(".localhost")
      ? "localhost"
      : labels.length > 2
        ? labels.slice(1).join(".")
        : hostname;
  return port ? `${domain}:${port}` : domain;
}

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(value);
    }, ms);
    return () => {
      clearTimeout(timer);
    };
  }, [value, ms]);
  return settled;
}
