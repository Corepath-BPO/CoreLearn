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
