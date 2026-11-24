-- Organisations no longer choose the name their email comes from. Every email
-- leaves from the installation's one Microsoft 365 mailbox, under that
-- mailbox's own display name, which Graph will not let a message change, so
-- the setting could never take effect in production. DECISIONS 222.

ALTER TABLE "tenants" DROP COLUMN "email_from_name";
