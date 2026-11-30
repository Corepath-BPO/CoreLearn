import { describe, expect, it } from "vitest";

import { composeMime, quotedPrintable } from "./mime.js";
import { renderEmail } from "./render.js";
import { MailTransportError, type OutgoingEmail } from "./transport.js";

/**
 * The MIME message Graph is handed, read back the way a mail client reads it:
 * headers unfolded and decoded, parts split at the boundary, bodies decoded
 * from quoted-printable. What comes back has to be what went in.
 */

const EMAIL: OutgoingEmail = {
  to: { address: "ada@example.com", name: "Ada Lovelace" },
  fromName: "Northwind Academy",
  replyTo: null,
  subject: "You're invited to Northwind Academy",
  html: "<p>Hello</p>",
  text: "Hello",
};

type Parsed = {
  raw: string[];
  headers: Map<string, string>;
  parts: { type: string; encoding: string; content: string }[];
};

function parse(mime: string): Parsed {
  const end = mime.indexOf("\r\n\r\n");
  const head = mime.slice(0, end);
  const raw = head.split("\r\n");
  const headers = new Map<string, string>();
  for (const line of head.replaceAll(/\r\n(?=[ \t])/g, "").split("\r\n")) {
    const colon = line.indexOf(":");
    headers.set(
      line.slice(0, colon).toLowerCase(),
      decodeWords(line.slice(colon + 1).trim()),
    );
  }

  const boundary = /boundary="([^"]+)"/.exec(headers.get("content-type") ?? "")?.[1];
  if (!boundary) throw new Error("No boundary");
  // Every delimiter is CRLF, `--`, the boundary; the first one's CRLF is the
  // blank line that ends the headers. The close delimiter adds `--`.
  const sections = `\r\n${mime.slice(end + 4)}`.split(`\r\n--${boundary}`);
  expect(sections[0]).toBe("");
  expect(sections.at(-1)).toBe("--\r\n");

  const parts = sections
    .slice(1, -1)
    .map((section) => section.slice("\r\n".length))
    .map((part) => {
      const split = part.indexOf("\r\n\r\n");
      const partHeaders = part.slice(0, split).split("\r\n");
      const value = (name: string) =>
        partHeaders
          .find((line) => line.toLowerCase().startsWith(`${name}:`))
          ?.slice(name.length + 1)
          .trim() ?? "";
      return {
        type: value("content-type"),
        encoding: value("content-transfer-encoding"),
        content: decodeQuotedPrintable(part.slice(split + 4)),
      };
    });

  return { raw, headers, parts };
}

/** RFC 2047: whitespace between two encoded words is not part of the text. */
function decodeWords(value: string): string {
  return value
    .replaceAll(/\?=\s+=\?/g, "?==?")
    .replaceAll(/=\?UTF-8\?B\?([A-Za-z0-9+/=]*)\?=/g, (_, b64: string) =>
      Buffer.from(b64, "base64").toString("utf8"),
    );
}

function decodeQuotedPrintable(content: string): string {
  const joined = content.replaceAll("=\r\n", "");
  const bytes: number[] = [];
  for (let i = 0; i < joined.length; i++) {
    if (joined[i] === "=") {
      bytes.push(Number.parseInt(joined.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(joined.charCodeAt(i));
    }
  }
  return Buffer.from(bytes).toString("utf8").replaceAll("\r\n", "\n");
}

describe("an email as MIME", () => {
  it("carries both versions, plain text first so clients prefer the HTML", () => {
    const { headers, parts } = parse(
      composeMime({
        ...EMAIL,
        text: "Hello\n\nLine two",
        html: "<p>Hello</p>\n<p>Two</p>",
      }),
    );

    expect(headers.get("mime-version")).toBe("1.0");
    expect(headers.get("content-type")).toMatch(/^multipart\/alternative; boundary="/);
    expect(parts).toEqual([
      {
        type: "text/plain; charset=utf-8",
        encoding: "quoted-printable",
        content: "Hello\n\nLine two",
      },
      {
        type: "text/html; charset=utf-8",
        encoding: "quoted-printable",
        content: "<p>Hello</p>\n<p>Two</p>",
      },
    ]);
  });

  it("comes back exactly as the app renders an email", () => {
    const rendered = renderEmail(
      {
        subject: "You're invited to Café Académie",
        title: "Join Café Académie",
        lines: [
          "Zoë has set you up with an account — choose a password to get started.",
          "x".repeat(300),
        ],
        action: {
          label: "Accept the invitation",
          href: "https://cafe.example.test/invite/abc=def",
        },
        reason: "You're getting this because Zoë invited this address.",
      },
      {
        productName: "Café Académie",
        brandColor: "#336699",
        appUrl: "https://cafe.example.test",
      },
      "Ada",
    );
    const { headers, parts } = parse(
      composeMime({
        ...EMAIL,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html,
      }),
    );

    expect(headers.get("subject")).toBe(rendered.subject);
    expect(parts.map((part) => part.content)).toEqual([
      rendered.text.replaceAll("\r\n", "\n"),
      rendered.html.replaceAll("\r\n", "\n"),
    ]);
  });

  it("says who it is to and where replies go, and leaves the sender to Exchange", () => {
    const { headers } = parse(composeMime({ ...EMAIL, replyTo: "help@acme.test" }));

    expect(headers.get("to")).toBe('"Ada Lovelace" <ada@example.com>');
    expect(headers.get("reply-to")).toBe("<help@acme.test>");
    expect(headers.get("subject")).toBe("You're invited to Northwind Academy");
    // Exchange sets these, and sends as the mailbox whatever a message says.
    expect(headers.has("from")).toBe(false);
    expect(headers.has("date")).toBe(false);
    expect(headers.has("message-id")).toBe(false);
  });

  it("has no Reply-To when the organisation gave none, and no name when there is none", () => {
    const { headers } = parse(
      composeMime({ ...EMAIL, to: { address: "ada@example.com", name: null } }),
    );

    expect(headers.has("reply-to")).toBe(false);
    expect(headers.get("to")).toBe("<ada@example.com>");
  });

  it("quotes a name with quotes in it", () => {
    const { headers } = parse(
      composeMime({
        ...EMAIL,
        to: { address: "ada@example.com", name: 'Ada "the Countess" L\\' },
      }),
    );

    expect(headers.get("to")).toBe('"Ada \\"the Countess\\" L\\\\" <ada@example.com>');
  });

  it("encodes what is not plain ASCII as UTF-8, and decodes back to it", () => {
    const subject = "Bienvenue à l'Académie — 東京 🎓";
    const { raw, headers } = parse(
      composeMime({
        ...EMAIL,
        subject,
        to: { address: "zoe@example.com", name: "Zoë Ångström" },
      }),
    );

    expect(headers.get("subject")).toBe(subject);
    expect(headers.get("to")).toBe("Zoë Ångström <zoe@example.com>");
    // The header block itself is ASCII.
    expect(raw.every((line) => /^[\x20-\x7e]*$/.test(line))).toBe(true);
  });

  it("keeps every header line short, however long the subject", () => {
    for (const subject of [
      Array.from({ length: 40 }, (_, i) => `word${String(i)}`).join(" "),
      "é".repeat(120),
      "🎓".repeat(50),
    ]) {
      const { raw, headers } = parse(
        composeMime({
          ...EMAIL,
          subject,
          to: {
            address: "someone.with.a.long.address@example.com",
            name: "ü".repeat(40),
          },
        }),
      );

      expect(headers.get("subject")).toBe(subject);
      expect(headers.get("to")).toBe(
        `${"ü".repeat(40)} <someone.with.a.long.address@example.com>`,
      );
      for (const line of raw) expect(line.length).toBeLessThanOrEqual(78);
    }
  });

  it("does not let a line break in a subject or a name start a header of its own", () => {
    const { raw, headers } = parse(
      composeMime({
        ...EMAIL,
        subject: "Hi\r\nBcc: attacker@evil.test",
        to: { address: "ada@example.com", name: "Eve\nBcc: other@evil.test" },
      }),
    );

    expect(raw.some((line) => /^bcc:/i.test(line))).toBe(false);
    expect(headers.has("bcc")).toBe(false);
    expect(headers.get("subject")).toBe("Hi Bcc: attacker@evil.test");
  });

  it("refuses an address a header cannot carry, permanently", () => {
    for (const address of [
      "a@b.test>\r\nBcc: c@d.test",
      "a b@c.test",
      "<a@b.test>",
      "nobody",
    ]) {
      const error = (() => {
        try {
          composeMime({ ...EMAIL, to: { address, name: null } });
        } catch (e) {
          return e;
        }
        return null;
      })();
      expect(error).toBeInstanceOf(MailTransportError);
      expect((error as MailTransportError).permanent).toBe(true);
    }
  });
});

describe("quoted-printable", () => {
  it("leaves plain text readable and encodes the rest", () => {
    expect(quotedPrintable("café = 100%")).toBe("caf=C3=A9 =3D 100%");
  });

  it("encodes a space or tab at the end of a line, which servers would strip", () => {
    expect(quotedPrintable("end \nalso\t")).toBe("end=20\r\nalso=09");
  });

  it("breaks long lines softly, never inside an encoded byte", () => {
    const content = `${"a".repeat(200)}\n${"é".repeat(80)}`;
    const encoded = quotedPrintable(content);

    for (const line of encoded.split("\r\n")) {
      expect(line.length).toBeLessThanOrEqual(76);
      expect(line).toMatch(/^(?:[^=]|=[0-9A-F]{2})*=?$/);
    }
    expect(decodeQuotedPrintable(encoded)).toBe(content);
  });
});
