import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";

import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./form";

/**
 * aria-describedby names only what is on the page. An id that matches nothing
 * describes nothing, and axe reports the field for review on every sign-in
 * and sign-up form, none of which has a description under its fields.
 */
function EmailForm({
  description,
  withMessage = true,
}: {
  description?: string;
  withMessage?: boolean;
}) {
  const form = useForm<{ email: string }>({ defaultValues: { email: "" } });
  return (
    <Form {...form}>
      <form
        onSubmit={(event) => void form.handleSubmit(() => undefined)(event)}
        noValidate
        aria-label="Email form"
      >
        <FormField
          control={form.control}
          name="email"
          rules={{ required: "Enter your email" }}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <input {...field} />
              </FormControl>
              {description ? <FormDescription>{description}</FormDescription> : null}
              {withMessage ? <FormMessage /> : null}
            </FormItem>
          )}
        />
        <button type="submit">Send</button>
      </form>
    </Form>
  );
}

/** Every id aria-describedby names, and whether each is on the page. */
function describedBy(element: HTMLElement): { id: string; found: boolean }[] {
  return (element.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => ({ id, found: document.getElementById(id) !== null }));
}

describe("FormControl", () => {
  it("points at no description when the field has none", () => {
    render(<EmailForm />);
    const input = screen.getByLabelText("Email");

    expect(input).not.toHaveAttribute("aria-describedby");
  });

  it("is described by its description when it has one", () => {
    render(<EmailForm description="The one you were invited at." />);
    const input = screen.getByLabelText("Email");

    expect(input).toHaveAccessibleDescription("The one you were invited at.");
    expect(describedBy(input).every((each) => each.found)).toBe(true);
  });

  it("is described by its error once there is one, and only by what exists", async () => {
    render(<EmailForm />);
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    const input = await screen.findByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter your email");
    expect(describedBy(input).every((each) => each.found)).toBe(true);
  });

  it("is described by the description, then the error", async () => {
    render(<EmailForm description="The one you were invited at." />);
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    const input = await screen.findByLabelText("Email");
    expect(input).toHaveAccessibleDescription(
      "The one you were invited at. Enter your email",
    );
  });

  it("names no message when its item shows none", async () => {
    render(<EmailForm withMessage={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    const input = await screen.findByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).not.toHaveAttribute("aria-describedby");
  });
});
