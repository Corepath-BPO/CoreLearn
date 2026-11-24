"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { EnvelopeSimple } from "@phosphor-icons/react/dist/ssr";
import { useForgotPassword, useFrontDoorForgotPassword } from "@corelearn/api-client";
import {
  ForgotPasswordRequestSchema,
  type ForgotPasswordRequest,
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
import { useAddress } from "@/lib/use-address";

export function ForgotPasswordForm() {
  /*
   * On the bare domain there is no organisation to reset the password at, so
   * the request goes to every organisation the address is at, and each sends
   * its own email — which also tells somebody who has forgotten their
   * organisation's address where it is. DECISIONS 212.
   */
  const address = useAddress();
  const atOrganisation = useForgotPassword();
  const atFrontDoor = useFrontDoorForgotPassword();
  const forgotPassword = address === "front-door" ? atFrontDoor : atOrganisation;

  const form = useForm<ForgotPasswordRequest>({
    resolver: zodResolver(ForgotPasswordRequestSchema),
    defaultValues: { email: "" },
  });

  function onSubmit(values: ForgotPasswordRequest) {
    forgotPassword.mutate(values);
  }

  /**
   * The confirmation deliberately does not say whether the address exists.
   * Telling someone "no account with that email" turns the form into a way of
   * checking who works here.
   */
  if (forgotPassword.isSuccess) {
    return (
      <div className="space-y-5 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
          <EnvelopeSimple size={24} weight={ICON_WEIGHT} aria-hidden />
        </span>
        <div>
          <h2 className="font-display text-xl">Check your email</h2>
          <p className="mt-2 text-sm text-pretty text-muted-foreground">
            {address === "front-door"
              ? `If ${form.getValues("email")} has an account, each organisation it is at is sending a link to set a new password there. They expire in an hour.`
              : `If ${form.getValues("email")} has an account here, a link to set a new password is on its way. It expires in an hour.`}
          </p>
        </div>
        <Button variant="outline" className="w-full" asChild>
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl">Forgot your password?</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          We will email you a link to set a new one.
        </p>
      </div>

      <Form {...form}>
        <form
          onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
          className="space-y-4"
          noValidate
        >
          <FormError error={forgotPassword.error} />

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
                    placeholder="you@yourcompany.com"
                    {...field}
                  />
                </FormControl>
                <FormDescription>
                  The address your organization set you up with.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button
            type="submit"
            className="w-full"
            // Until it is known where to send the request.
            disabled={forgotPassword.isPending || address === "pending"}
          >
            {forgotPassword.isPending ? "Sending…" : "Send the link"}
          </Button>

          <Button variant="ghost" className="w-full" asChild>
            <Link href="/login">Back to sign in</Link>
          </Button>
        </form>
      </Form>
    </div>
  );
}
