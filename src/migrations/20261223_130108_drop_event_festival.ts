import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** The category replaces the festival tick box and is empty for other event types. */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   UPDATE "events" SET "category" = 'festival' WHERE "type" = 'event' AND "festival";
  UPDATE "events" SET "category" = NULL WHERE "type" <> 'event';
  UPDATE "_events_v" SET "version_category" = 'festival' WHERE "version_type" = 'event' AND "version_festival";
  UPDATE "_events_v" SET "version_category" = NULL WHERE "version_type" <> 'event';
  ALTER TABLE "events" DROP COLUMN "festival";
  ALTER TABLE "_events_v" DROP COLUMN "version_festival";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "events" ADD COLUMN "festival" boolean DEFAULT false;
  ALTER TABLE "_events_v" ADD COLUMN "version_festival" boolean DEFAULT false;
  UPDATE "events" SET "festival" = true WHERE "category" = 'festival';
  UPDATE "_events_v" SET "version_festival" = true WHERE "version_category" = 'festival';`)
}
