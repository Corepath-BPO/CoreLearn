"use client";

import { useTenant } from "@corelearn/api-client";

/**
 * Who to ask, under every signed-out screen: the organisation's help contact
 * when it has named one, and its administrator when it has not.
 */
export function HelpContact() {
  const tenant = useTenant();
  const email = tenant.data?.supportEmail ?? null;

  return (
    <p className="mt-6 text-center text-xs text-muted-foreground">
      {email ? (
        <>
          Having trouble?{" "}
          <a
            href={`mailto:${email}`}
            className="font-medium text-primary-strong hover:underline"
          >
            {email}
          </a>{" "}
          can help.
        </>
      ) : (
        <>Having trouble? Ask your organisation&rsquo;s administrator.</>
      )}
    </p>
  );
}
