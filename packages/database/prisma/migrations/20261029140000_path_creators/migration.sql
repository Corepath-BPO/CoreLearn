-- Who made each learning path, so an instructor can manage their own.
-- DECISIONS 216. Existing paths have no recorded maker and stay null: they
-- belong to the administrators, as every path did until now.

ALTER TABLE "learning_paths" ADD COLUMN "created_by_id" TEXT;

CREATE INDEX "learning_paths_created_by_id_idx" ON "learning_paths"("created_by_id");

ALTER TABLE "learning_paths" ADD CONSTRAINT "learning_paths_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
