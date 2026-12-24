import { isStarterText } from "@corelearn/contracts";

/**
 * The props for a text field that may still hold the words it was added with.
 *
 * Those words are real values ("New question", "A word to learn"), so a field
 * showing them invited typing onto the end of them. Shown instead as an empty
 * field with them as its placeholder, typing replaces them; left alone, the
 * value is unchanged and the publish check still calls the block unfinished.
 * DECISIONS 238.
 */
export function starterField(
  value: string,
  placeholder?: string,
): { value: string; placeholder: string | undefined } {
  return isStarterText(value)
    ? { value: "", placeholder: value.trim() }
    : { value, placeholder };
}

/** What Add a point stores in a new list point. */
export const LIST_POINT_STAND_IN = "Another point";

/**
 * The same for a list point. A point added with Add a point has stored
 * "Another point" for a long time, and live, published lessons still hold it.
 * The publish check does not count it as starter text, because unit readiness
 * uses the same test and those lessons would disappear for learners. So it is a
 * placeholder here in the builder only. DECISIONS 289.
 */
export function listPointField(value: string): {
  value: string;
  placeholder: string | undefined;
} {
  return value === LIST_POINT_STAND_IN
    ? { value: "", placeholder: LIST_POINT_STAND_IN }
    : starterField(value);
}

/**
 * The same for an address that starts as a stand-in, such as a new embed's
 * `example.com/replace-this`: shown as an empty field with `placeholder`, and
 * emptied, it goes back to the stand-in, because a block without an address is
 * not one the lesson can save. DECISIONS 289.
 */
export function starterAddress(
  value: string,
  starter: string,
  placeholder: string,
): { value: string; placeholder: string; stored: (typed: string) => string } {
  return {
    value: value === starter ? "" : value,
    placeholder,
    stored: (typed) => (typed.trim() === "" ? starter : typed),
  };
}
