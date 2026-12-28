/**
 * Requests a minute from one client address on the steps every person in an
 * office may take in the same minute: signing in, at an organisation's
 * address or the bare domain, trading the handoff, and opening and accepting
 * an invitation or a reset link (DECISIONS 310).
 *
 * Counted per client address, and contact centres put a whole floor behind
 * one. 200 is a hundred people signing in in the same minute, twice over.
 * Guessing is not what this stops: wrong passwords are counted on their own,
 * per email and per address (SignInFailures), and the links carry 256 random
 * bits. It bounds the work one address can ask for — at most 200 password
 * checks a minute at an organisation's address, 600 at the bare domain.
 */
export const OFFICE_PER_MINUTE = { default: { limit: 200, ttl: 60_000 } } as const;
