-- Somebody's role was changed. DECISIONS 313. On its own, as an enum value
-- added in a transaction cannot be used until that transaction has committed.
ALTER TYPE "ActivityAction" ADD VALUE 'ROLE_CHANGED';
