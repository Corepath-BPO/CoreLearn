/**
 * The marketing site's one entrance curve: fast out of the blocks, long settle.
 * Shared by Motion transitions, the phone's timeline and the hero's CSS (as
 * `--ease-out-expo` in globals.css), so everything on the page lands alike.
 */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
