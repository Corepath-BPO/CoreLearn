import { TokenReadout } from "@/features/dev/token-readout";

/**
 * Class names are written out in full rather than built from a template,
 * because Tailwind only generates utilities it can find as literal text in the
 * source. A loop over step numbers would produce no CSS at all.
 */
const STEPS = [
  { step: 50, swatch: "bg-primary-50", text: "text-primary-50" },
  { step: 100, swatch: "bg-primary-100", text: "text-primary-100" },
  { step: 200, swatch: "bg-primary-200", text: "text-primary-200" },
  { step: 300, swatch: "bg-primary-300", text: "text-primary-300" },
  { step: 400, swatch: "bg-primary-400", text: "text-primary-400" },
  { step: 500, swatch: "bg-primary-500", text: "text-primary-500" },
  { step: 600, swatch: "bg-primary-600", text: "text-primary-600" },
  { step: 700, swatch: "bg-primary-700", text: "text-primary-700" },
  { step: 800, swatch: "bg-primary-800", text: "text-primary-800" },
  { step: 900, swatch: "bg-primary-900", text: "text-primary-900" },
  { step: 950, swatch: "bg-primary-950", text: "text-primary-950" },
] as const;

/** Measured against --background; asserted in the theme contrast test. */
const TEXT_SAFE_FROM = 700;
const NON_TEXT_SAFE_FROM = 600;

export function PrimaryScale() {
  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-card border border-border">
        <div className="flex h-16">
          {STEPS.map(({ step, swatch }) => (
            <div key={step} className={`flex-1 ${swatch}`} />
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-xl text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="py-2 font-medium text-muted-foreground">Step</th>
              <th className="py-2 font-medium text-muted-foreground">Value</th>
              <th className="py-2 font-medium text-muted-foreground">As text</th>
              <th className="py-2 font-medium text-muted-foreground">Safe for</th>
            </tr>
          </thead>
          <tbody>
            {STEPS.map(({ step, swatch, text }) => (
              <tr key={step} className="border-b border-border last:border-0">
                <td className="py-2.5">
                  <span className="flex items-center gap-2.5">
                    <span
                      className={`inline-block size-5 rounded-control border border-border ${swatch}`}
                    />
                    <span className="font-mono text-xs tabular-nums">{step}</span>
                  </span>
                </td>
                <td className="py-2.5 text-muted-foreground">
                  <TokenReadout name={`primary-${String(step)}`} />
                </td>
                <td className={`py-2.5 font-medium ${text}`}>Continue lesson</td>
                <td className="py-2.5 text-xs text-muted-foreground">
                  {step >= TEXT_SAFE_FROM
                    ? "Body text"
                    : step >= NON_TEXT_SAFE_FROM
                      ? "Large text, borders, icons"
                      : "Fills only"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
