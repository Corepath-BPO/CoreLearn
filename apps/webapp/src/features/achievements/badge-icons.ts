import {
  Certificate,
  Crown,
  Fire,
  Handshake,
  Lightning,
  Medal,
  Rocket,
  Target,
} from "@phosphor-icons/react/dist/ssr";
import type { Badge } from "@corelearn/contracts";
import type { PhosphorIcon } from "@corelearn/ui/lib/icon";

/**
 * The one place a badge's `iconKey` becomes a component.
 *
 * The API names a key, never a component — that is what lets the icon set
 * change without a migration, and what stops the contract depending on
 * Phosphor. A `Record` over the enum means adding a key to the contract is a
 * type error here until it is mapped.
 */
export const BADGE_ICONS: Record<Badge["iconKey"], PhosphorIcon> = {
  rocket: Rocket,
  medal: Medal,
  fire: Fire,
  certificate: Certificate,
  target: Target,
  lightning: Lightning,
  crown: Crown,
  handshake: Handshake,
};
