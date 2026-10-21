"use client";

import { useState } from "react";
import { EnvelopeSimple } from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Textarea } from "@corelearn/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { CONTACT_EMAIL } from "@/lib/site";

const TOPICS = [
  { value: "demo", label: "I would like a demo" },
  { value: "pricing", label: "A question about pricing" },
  { value: "migration", label: "Moving from another platform" },
  { value: "security", label: "Security or data processing" },
  { value: "other", label: "Something else" },
] as const;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * The contact form.
 *
 * It composes an email rather than posting anywhere, because there is no API
 * to post to until phase 2 and a form that accepts a message into nothing is
 * worse than no form at all. The button says what it does — a submit that
 * silently opened a mail client would be its own small betrayal — and the
 * address is on the page as plain text for anyone whose browser has no mail
 * handler.
 *
 * Validation runs on submit rather than on every keystroke: telling somebody
 * their email address is invalid while they are still typing the @ is a
 * pattern that only annoys.
 */
export function ContactForm() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    organisation: "",
    topic: "demo",
    message: "",
  });
  const [showErrors, setShowErrors] = useState(false);

  const errors = {
    name: form.name.trim().length === 0 ? "Tell us who you are." : null,
    email: !EMAIL.test(form.email.trim()) ? "We need an address we can reply to." : null,
    message:
      form.message.trim().length < 10 ? "A sentence or two about what you need." : null,
  };
  const valid = Object.values(errors).every((error) => error === null);

  function set<TKey extends keyof typeof form>(key: TKey, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function compose() {
    const topic = TOPICS.find((item) => item.value === form.topic)?.label ?? "Enquiry";
    const body = [
      form.message.trim(),
      "",
      "—",
      form.name.trim(),
      form.organisation.trim(),
      form.email.trim(),
    ]
      .filter((line) => line.length > 0 || line === "")
      .join("\n");

    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
      topic,
    )}&body=${encodeURIComponent(body)}`;
  }

  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setShowErrors(true);
        if (valid) compose();
      }}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="contact-name">Your name</Label>
          <Input
            id="contact-name"
            value={form.name}
            autoComplete="name"
            className="mt-2"
            aria-invalid={showErrors && errors.name !== null}
            aria-describedby={
              showErrors && errors.name ? "contact-name-error" : undefined
            }
            onChange={(event) => {
              set("name", event.target.value);
            }}
          />
          {showErrors && errors.name ? (
            <p
              id="contact-name-error"
              role="alert"
              className="pt-1.5 text-sm text-destructive"
            >
              {errors.name}
            </p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="contact-email">Email</Label>
          <Input
            id="contact-email"
            type="email"
            value={form.email}
            autoComplete="email"
            className="mt-2"
            aria-invalid={showErrors && errors.email !== null}
            aria-describedby={
              showErrors && errors.email ? "contact-email-error" : undefined
            }
            onChange={(event) => {
              set("email", event.target.value);
            }}
          />
          {showErrors && errors.email ? (
            <p
              id="contact-email-error"
              role="alert"
              className="pt-1.5 text-sm text-destructive"
            >
              {errors.email}
            </p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="contact-org">Organisation</Label>
          <Input
            id="contact-org"
            value={form.organisation}
            autoComplete="organization"
            className="mt-2"
            placeholder="Optional"
            onChange={(event) => {
              set("organisation", event.target.value);
            }}
          />
        </div>

        <div>
          <Label htmlFor="contact-topic">What about?</Label>
          <Select
            value={form.topic}
            onValueChange={(value) => {
              set("topic", value);
            }}
          >
            <SelectTrigger id="contact-topic" className="mt-2 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TOPICS.map((topic) => (
                <SelectItem key={topic.value} value={topic.value}>
                  {topic.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <Label htmlFor="contact-message">Message</Label>
        <Textarea
          id="contact-message"
          rows={6}
          value={form.message}
          className="mt-2"
          placeholder="How many people, what you need them to learn, and by when."
          aria-invalid={showErrors && errors.message !== null}
          aria-describedby={
            showErrors && errors.message ? "contact-message-error" : undefined
          }
          onChange={(event) => {
            set("message", event.target.value);
          }}
        />
        {showErrors && errors.message ? (
          <p
            id="contact-message-error"
            role="alert"
            className="pt-1.5 text-sm text-destructive"
          >
            {errors.message}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg">
          <EnvelopeSimple weight={ICON_WEIGHT} aria-hidden />
          Compose the email
        </Button>
        <p className="text-sm text-muted-foreground">
          Opens your email app with this filled in.
        </p>
      </div>
    </form>
  );
}
