/**
 * Turning a message into an email.
 *
 * One layout for every kind: the organisation's name across the top, a
 * heading, a few short paragraphs, one button, and a line saying why this
 * arrived. Tables and inline styles, because that is what Outlook renders —
 * and Outlook is what an organisation on Microsoft 365 reads it in.
 *
 * No logo. An uploaded logo is a data URL, which Gmail and Outlook both
 * refuse to show; a hosted one is often SVG, which they also refuse. A
 * broken-image box at the top of every email is worse than the
 * organisation's name set in type, which is what the app falls back to as
 * well.
 */

export type Brand = {
  /** What people sign in to: the product name, or the organisation's name. */
  productName: string;
  /** Hex. Drives the button and the rule under the header. */
  brandColor: string;
  /** Absolute origin of this organisation's app, no trailing slash. */
  appUrl: string;
};

/** What every email says, independent of how it is laid out. */
export type Message = {
  subject: string;
  /** The heading, and the in-app notification's title. */
  title: string;
  /** Plain-text paragraphs. The first doubles as the notification's body. */
  lines: string[];
  /** A path in the app, or an absolute URL for a link minted with a token. */
  action: { label: string; href: string } | null;
  /** Why this arrived, and what to do about it if it should not have. */
  reason: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

export function renderEmail(
  message: Message,
  brand: Brand,
  recipientName: string | null,
): RenderedEmail {
  const href = message.action ? absolute(message.action.href, brand.appUrl) : null;
  const greeting = recipientName ? `Hi ${recipientName},` : "Hi,";
  const buttonText = readableOn(brand.brandColor);

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(message.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f2;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px;">
<tr><td style="padding:24px 32px 16px;border-bottom:3px solid ${escape(brand.brandColor)};font-family:Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;color:#1a1a1a;">${escape(brand.productName)}</td></tr>
<tr><td style="padding:28px 32px 8px;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#1a1a1a;">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;">${escape(message.title)}</h1>
<p style="margin:0 0 12px;font-size:16px;line-height:1.5;">${escape(greeting)}</p>
${message.lines.map((line) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.5;">${escape(line)}</p>`).join("\n")}
</td></tr>
${
  href && message.action
    ? `<tr><td style="padding:12px 32px 28px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:6px;background:${escape(brand.brandColor)};">
<a href="${escape(href)}" style="display:inline-block;padding:12px 22px;font-family:Segoe UI,Helvetica,Arial,sans-serif;font-size:16px;font-weight:600;color:${buttonText};text-decoration:none;border-radius:6px;">${escape(message.action.label)}</a>
</td></tr></table>
<p style="margin:16px 0 0;font-family:Segoe UI,Helvetica,Arial,sans-serif;font-size:13px;line-height:1.5;color:#5c5c5c;">Or paste this into your browser: <a href="${escape(href)}" style="color:#5c5c5c;word-break:break-all;">${escape(href)}</a></p>
</td></tr>`
    : ""
}
<tr><td style="padding:20px 32px 28px;border-top:1px solid #e6e6e3;font-family:Segoe UI,Helvetica,Arial,sans-serif;font-size:13px;line-height:1.5;color:#5c5c5c;">${escape(message.reason)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    brand.productName,
    "",
    message.title,
    "",
    greeting,
    "",
    ...message.lines.flatMap((line) => [line, ""]),
    ...(href && message.action ? [`${message.action.label}: ${href}`, ""] : []),
    "--",
    message.reason,
  ].join("\n");

  return { subject: message.subject, html, text };
}

/**
 * Every value that reaches the HTML goes through this.
 *
 * Names and course titles are written by people, and an email client is a
 * renderer like any other: a course called `<img src=x onerror=…>` would be
 * markup in somebody's inbox without it.
 */
export function escape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** A path becomes this organisation's address; a full URL is left alone. */
function absolute(href: string, appUrl: string): string {
  return /^https?:\/\//i.test(href)
    ? href
    : `${appUrl}${href.startsWith("/") ? "" : "/"}${href}`;
}

/**
 * Black or white text on the brand colour, whichever reads.
 *
 * The app derives a whole accessible palette from the brand colour; an email
 * needs one decision, so this makes it with the WCAG contrast ratio and
 * leaves the colour itself alone. A colour that is not a six-digit hex — it
 * should always be, the contract says so — gets white, the common case.
 */
export function readableOn(hex: string): "#ffffff" | "#111111" {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match?.[1]) return "#ffffff";

  const value = Number.parseInt(match[1], 16);
  const channel = (shift: number) => {
    const c = ((value >> shift) & 0xff) / 255;
    return c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);

  const onWhite = 1.05 / (luminance + 0.05);
  const onBlack = (luminance + 0.05) / 0.05;
  return onWhite >= onBlack ? "#ffffff" : "#111111";
}
