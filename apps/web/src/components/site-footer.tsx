import Link from "next/link";

import { BrandMark } from "@corelearn/ui/components/brand";

import { CONTACT_EMAIL, NAV_LINKS, signInUrl } from "@/lib/site";

/**
 * The footer.
 *
 * Every link goes somewhere that exists. A footer padded out with Careers,
 * Blog and Status pages that 404 is the oldest tell that a site is a mock-up,
 * and it costs trust for no benefit.
 */
export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-muted/40">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <div className="flex items-center gap-2.5">
            <BrandMark size={24} />
            <span className="font-display text-base">CoreLearn</span>
          </div>
          <p className="max-w-reading pt-3 text-sm text-pretty text-muted-foreground">
            Workplace training people actually finish. Build a course, enrol your team,
            and see who is on track.
          </p>
        </div>

        <nav aria-labelledby="footer-product">
          <h2 id="footer-product" className="pb-3 text-sm font-medium">
            Product
          </h2>
          <ul className="space-y-2 text-sm">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-muted-foreground underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline"
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <a
                href={signInUrl}
                className="text-muted-foreground underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline"
              >
                Sign in
              </a>
            </li>
          </ul>
        </nav>

        <div>
          <h2 className="pb-3 text-sm font-medium">Get in touch</h2>
          <p className="text-sm">
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="text-muted-foreground underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline"
            >
              {CONTACT_EMAIL}
            </a>
          </p>
        </div>
      </div>

      <div className="border-t border-border">
        <p className="mx-auto max-w-7xl px-4 py-5 text-sm text-muted-foreground sm:px-6">
          © {new Date().getFullYear()} CoreLearn. A demonstration product, not a real
          company.
        </p>
      </div>
    </footer>
  );
}
