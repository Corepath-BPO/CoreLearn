"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { CaretRight } from "@phosphor-icons/react/dist/ssr";
import { ApiClientError, useFrontDoorSignIn } from "@corelearn/api-client";
import {
  LoginRequestSchema,
  type FrontDoorOrganisation,
  type FrontDoorSignInRequest,
  type LoginRequest,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Form } from "@corelearn/ui/components/form";
import { Separator } from "@corelearn/ui/components/separator";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { CredentialFields } from "@/components/auth/credential-fields";
import { FormError } from "@/components/auth/form-error";
import { SsoButtons } from "@/components/auth/sso-buttons";
import { handoffUrl } from "@/lib/sign-in-redirect";

/**
 * Signing in on the bare domain, which belongs to no organisation.
 *
 * The API checks the password at every organisation the address is at and
 * answers with the ones it opens. One, and this goes straight there; several,
 * and the person picks — the password is sent again with the choice rather
 * than anything being remembered in between. Going there is a full page load
 * to the organisation's own address, which trades the handoff for a session
 * and carries on to `?next=`. See DECISIONS 212.
 */
export function FrontDoorSignInForm() {
  // Set by the proxy when it sent somebody here from a page they asked for.
  const next = useSearchParams().get("next");
  const signIn = useFrontDoorSignIn();
  const [choices, setChoices] = useState<FrontDoorOrganisation[] | null>(null);
  const [goingTo, setGoingTo] = useState<string | null>(null);

  const form = useForm<LoginRequest>({
    resolver: zodResolver(LoginRequestSchema),
    defaultValues: { email: "", password: "" },
  });

  function submit(request: FrontDoorSignInRequest) {
    signIn.mutate(request, {
      onSuccess: (answer) => {
        if (answer.kind === "choose") {
          setChoices(answer.organisations);
          return;
        }
        setGoingTo(answer.organisation.name);
        window.location.assign(handoffUrl(answer.organisation.url, answer.token, next));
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

  if (goingTo) {
    return (
      <div className="space-y-4" aria-busy>
        <h2 className="font-display text-xl" role="status">
          Taking you to {goingTo}…
        </h2>
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    );
  }

  if (choices) {
    return (
      <OrganisationChoice
        organisations={choices}
        pending={signIn.isPending}
        error={signIn.error}
        onChoose={(slug) => {
          submit({ ...form.getValues(), organisation: slug });
        }}
        onBack={() => {
          setChoices(null);
          signIn.reset();
          form.resetField("password");
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl">Sign in</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Use the email address your organisation set you up with, and we will take you
          there.
        </p>
      </div>

      <SsoButtons frontDoor />

      <div className="flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="text-xs text-muted-foreground">or</span>
        <Separator className="flex-1" />
      </div>

      <Form {...form}>
        <form
          onSubmit={(event) => void form.handleSubmit(submit)(event)}
          className="space-y-4"
          noValidate
        >
          <FormError error={signIn.error} />

          <CredentialFields control={form.control} />

          <Button type="submit" className="w-full" disabled={signIn.isPending}>
            {signIn.isPending ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </Form>

      <p className="text-center text-sm text-muted-foreground">
        New to CoreLearn?{" "}
        <Link href="/signup" className="font-medium text-primary-strong hover:underline">
          Create an organisation
        </Link>
      </p>
    </div>
  );
}

/**
 * The organisations this password opens, when it opens more than one. Each is
 * named with its address, so two with similar names can be told apart.
 */
function OrganisationChoice({
  organisations,
  pending,
  error,
  onChoose,
  onBack,
}: {
  organisations: FrontDoorOrganisation[];
  pending: boolean;
  error: Error | null;
  onChoose: (slug: string) => void;
  onBack: () => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl">Choose an organisation</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          You have an account at each of these. Which one now?
        </p>
      </div>

      <FormError error={error} />

      <ul className="space-y-2">
        {organisations.map((organisation) => (
          <li key={organisation.slug}>
            <Button
              type="button"
              variant="outline"
              className="h-auto w-full justify-between gap-3 py-3 text-left"
              disabled={pending}
              onClick={() => {
                onChoose(organisation.slug);
              }}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{organisation.name}</span>
                <span className="block truncate text-xs font-normal text-muted-foreground">
                  {new URL(organisation.url).host}
                </span>
              </span>
              <CaretRight weight={ICON_WEIGHT} aria-hidden className="shrink-0" />
            </Button>
          </li>
        ))}
      </ul>

      <Button type="button" variant="ghost" className="w-full" onClick={onBack}>
        Use a different account
      </Button>
    </div>
  );
}
