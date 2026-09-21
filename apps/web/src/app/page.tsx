import { ArrowRight } from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";

/**
 * Placeholder landing page. The real marketing site — landing, features,
 * pricing, contact — is M9. This page exists so M0 can prove that the shared
 * UI package and design tokens render identically in both Next apps.
 */
export default function LandingPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center px-4 py-16 sm:px-6">
      <p className="text-sm font-medium text-primary-strong">CoreLearn</p>
      <h1 className="mt-3 font-display text-5xl">Training people actually finish.</h1>
      <p className="mt-5 max-w-reading text-lg text-muted-foreground">
        Build a course, enrol your team, and see exactly who is on track — without the
        admin work that usually comes with it.
      </p>

      <div className="mt-8 flex flex-wrap gap-3">
        <Button size="lg" asChild>
          <a href="http://localhost:3001">
            Open the app
            <ArrowRight />
          </a>
        </Button>
        <Button size="lg" variant="outline" asChild>
          <a href="http://localhost:3001/dev/kitchen-sink">View the design system</a>
        </Button>
      </div>

      <p className="mt-12 text-sm text-muted-foreground">
        Marketing site content lands in M9. This page is the M0 wiring check.
      </p>
    </main>
  );
}
