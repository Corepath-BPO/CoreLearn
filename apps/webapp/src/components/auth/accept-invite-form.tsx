"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useAcceptInvite, useInvitePreview } from "@corelearn/api-client";
import {
  AcceptInviteRequestSchema,
  type AcceptInviteRequest,
} from "@corelearn/contracts";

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
import { Skeleton } from "@corelearn/ui/components/skeleton";

import { FormError } from "@/components/auth/form-error";
import { PasswordFields } from "@/components/auth/password-fields";

export function AcceptInviteForm({ token }: { token: string }) {
  const router = useRouter();
  const preview = useInvitePreview(token);
  const acceptInvite = useAcceptInvite();

  const form = useForm<AcceptInviteRequest>({
    resolver: zodResolver(AcceptInviteRequestSchema),
    defaultValues: {
      token,
      firstName: "",
      lastName: "",
      password: "",
      confirmPassword: "",
    },
  });

  function onSubmit(values: AcceptInviteRequest) {
    acceptInvite.mutate(values, {
      onSuccess: () => {
        router.push("/");
      },
    });
  }

  if (preview.isPending) {
    return (
      <div className="space-y-4" aria-busy>
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (preview.error || !preview.data) {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="font-display text-xl">That invite is no longer valid</h2>
          <p className="mt-2 text-sm text-pretty text-muted-foreground">
            Invites expire after seven days and can only be used once. Ask whoever invited
            you to send a new one.
          </p>
        </div>
        <Button variant="outline" className="w-full" asChild>
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  const invite = preview.data;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl">Join {invite.organizationName}</h2>
        <p className="mt-1.5 text-sm text-pretty text-muted-foreground">
          {invite.invitedByName} invited {invite.email}. Set your name and a password, and
          you are in.
        </p>
      </div>

      <Form {...form}>
        <form
          onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
          className="space-y-4"
          noValidate
        >
          <FormError error={acceptInvite.error} />

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="firstName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>First name</FormLabel>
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

          <PasswordFields
            form={form}
            passwordName="password"
            confirmName="confirmPassword"
          />

          <Button type="submit" className="w-full" disabled={acceptInvite.isPending}>
            {acceptInvite.isPending ? "Setting up…" : "Join and start learning"}
          </Button>
        </form>
      </Form>
    </div>
  );
}
