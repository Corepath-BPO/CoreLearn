"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import {
  Controller,
  FormProvider,
  useFormContext,
  useFormState,
  type ControllerProps,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";

import { cn } from "@corelearn/ui/lib/utils";
import { Label } from "@corelearn/ui/components/label";

/**
 * Form primitives over react-hook-form.
 *
 * Written by hand rather than pulled from the registry: the registry version
 * depends on `button`, and adding it would have overwritten the CoreLearn
 * Button. Two deliberate changes from the stock version:
 *
 *   - FormMessage is a live region, so a validation error is announced rather
 *     than only appearing. Stock shadcn renders a plain <p>.
 *   - The error message is wired into aria-describedby alongside the
 *     description, so a screen reader reads both, in that order. Each only
 *     while it is on the page: an id that matches nothing describes nothing,
 *     and axe flags it.
 */

const Form = FormProvider;

type FormFieldContextValue<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> = { name: TName };

const FormFieldContext = React.createContext<FormFieldContextValue | null>(null);
const FormItemContext = React.createContext<{
  id: string;
  /** Whether a FormDescription is rendered in this item. */
  hasDescription: boolean;
  setHasDescription: (present: boolean) => void;
  /** Whether a FormMessage is showing something in this item. */
  hasMessage: boolean;
  setHasMessage: (present: boolean) => void;
} | null>(null);

function FormField<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>(props: ControllerProps<TFieldValues, TName>) {
  return (
    <FormFieldContext.Provider value={{ name: props.name }}>
      <Controller {...props} />
    </FormFieldContext.Provider>
  );
}

function useFormField() {
  const fieldContext = React.useContext(FormFieldContext);
  const itemContext = React.useContext(FormItemContext);
  const { getFieldState } = useFormContext();
  const formState = useFormState({ name: fieldContext?.name ?? "" });

  if (!fieldContext) throw new Error("useFormField must be used inside a <FormField>");
  if (!itemContext) throw new Error("useFormField must be used inside a <FormItem>");

  const fieldState = getFieldState(fieldContext.name, formState);
  const { id, hasDescription, hasMessage } = itemContext;

  return {
    id,
    hasDescription,
    hasMessage,
    name: fieldContext.name,
    formItemId: `${id}-field`,
    formDescriptionId: `${id}-description`,
    formMessageId: `${id}-message`,
    ...fieldState,
  };
}

function FormItem({ className, ...props }: React.ComponentProps<"div">) {
  const id = React.useId();
  const [hasDescription, setHasDescription] = React.useState(false);
  const [hasMessage, setHasMessage] = React.useState(false);
  const item = React.useMemo(
    () => ({ id, hasDescription, setHasDescription, hasMessage, setHasMessage }),
    [id, hasDescription, hasMessage],
  );
  return (
    <FormItemContext.Provider value={item}>
      <div data-slot="form-item" className={cn("grid gap-2", className)} {...props} />
    </FormItemContext.Provider>
  );
}

function FormLabel({ className, ...props }: React.ComponentProps<typeof Label>) {
  const { error, formItemId } = useFormField();
  return (
    <Label
      data-slot="form-label"
      data-error={Boolean(error)}
      className={cn("data-[error=true]:text-destructive", className)}
      htmlFor={formItemId}
      {...props}
    />
  );
}

function FormControl({ ...props }: React.ComponentProps<typeof Slot>) {
  const {
    error,
    hasDescription,
    hasMessage,
    formItemId,
    formDescriptionId,
    formMessageId,
  } = useFormField();
  // The error only once a FormMessage is showing it: an item can leave one out.
  const describedBy = [
    hasDescription && formDescriptionId,
    error && hasMessage && formMessageId,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Slot
      data-slot="form-control"
      id={formItemId}
      aria-describedby={describedBy || undefined}
      aria-invalid={Boolean(error)}
      {...props}
    />
  );
}

function FormDescription({ className, ...props }: React.ComponentProps<"p">) {
  const { formDescriptionId } = useFormField();
  const setHasDescription = React.useContext(FormItemContext)?.setHasDescription;
  React.useEffect(() => {
    setHasDescription?.(true);
    return () => setHasDescription?.(false);
  }, [setHasDescription]);
  return (
    <p
      data-slot="form-description"
      id={formDescriptionId}
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

function FormMessage({ className, children, ...props }: React.ComponentProps<"p">) {
  const { error, formMessageId } = useFormField();
  const body = error ? String(error.message ?? "") : children;
  const setHasMessage = React.useContext(FormItemContext)?.setHasMessage;
  const showing = Boolean(body);
  React.useEffect(() => {
    if (!showing) return;
    setHasMessage?.(true);
    return () => setHasMessage?.(false);
  }, [setHasMessage, showing]);

  if (!body) return null;

  return (
    <p
      data-slot="form-message"
      id={formMessageId}
      // Announced when it appears, rather than only being visible.
      role="alert"
      className={cn("text-sm text-destructive", className)}
      {...props}
    >
      {body}
    </p>
  );
}

export {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  useFormField,
};
