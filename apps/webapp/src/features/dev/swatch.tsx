import { TokenReadout } from "./token-readout";
import type { TokenSpec } from "./tokens";

export function Swatch({ token }: { token: TokenSpec }) {
  return (
    <div className="overflow-hidden rounded-card border border-border">
      <div
        className="flex h-24 flex-col justify-end gap-1 p-3"
        style={{
          backgroundColor: `var(--${token.name})`,
          color: `var(--${token.on ?? "foreground"})`,
        }}
      >
        <span className="text-sm font-medium">--{token.name}</span>
        <TokenReadout name={token.name} />
      </div>
      {token.note ? (
        <p className="border-t border-border bg-card px-3 py-2 text-xs text-muted-foreground">
          {token.note}
        </p>
      ) : null}
    </div>
  );
}
