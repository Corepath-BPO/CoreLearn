"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { useResetPassword } from "@corelearn/api-client";
import {
  ResetPasswordRequestSchema,
  type ResetPasswordRequest,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Form } from "@corelearn/ui/components/form";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { FormError } from "@/components/auth/form-error";
import { PasswordFields } from "@/components/auth/password-fields";

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const resetPassword = useResetPassword();

  const form = useForm<ResetPasswordRequest>({
    resolver: zodResolver(ResetPasswordRequestSchema),
    defaultValues: { token, password: "", confirmPassword: "" },
  });

  function onSubmit(values: ResetPasswordRequest) {
    resetPassword.mutate(values);
  }

  /** A reset link with no token cannot be acted on, so say so rather than failing later. */
  if (!token) {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="font-display text-xl">That link is incomplete</h2>
          <p className="mt-2 text-sm text-pretty text-muted-foreground">
            Password reset links expire after an hour and can only be used once. Request a
            new one and it will arrive in a moment.
          </p>
        </div>
        <Button className="w-full" asChild>
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </div>
    );
  }

  if (resetPassword.isSuccess) {
    return (
      <div className="space-y-5 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
          <CheckCircle size={24} weight={ICON_WEIGHT} aria-hidden />
        </span>
        <div>
          <h2 className="font-display text-xl">Password changed</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in with your new password.
          </p>
        </div>
        <Button
          className="w-full"
          onClick={() => {
            router.push("/login");
          }}
        >
          Go to sign in
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl">Set a new password</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose something you have not used here before.
        </p>
      </div>

      <Form {...form}>
        <form
          onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
          className="space-y-4"
          noValidate
        >
          <FormError error={resetPassword.error} />

          <PasswordFields
            form={form}
            passwordName="password"
            confirmName="confirmPassword"
            label="New password"
          />

          <Button type="submit" className="w-full" disabled={resetPassword.isPending}>
            {resetPassword.isPending ? "Saving…" : "Save new password"}
          </Button>
        </form>
      </Form>
    </div>
  );
}
