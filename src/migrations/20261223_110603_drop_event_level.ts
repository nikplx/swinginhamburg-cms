import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** The beginner tick box replaces the level; other levels are dropped. */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   UPDATE "events" SET "beginner" = true WHERE "type" = 'class' AND "level" = 'beginner';
  UPDATE "_events_v" SET "version_beginner" = true WHERE "version_type" = 'class' AND "version_level" = 'beginner';
  ALTER TABLE "events" DROP COLUMN "level";
  ALTER TABLE "_events_v" DROP COLUMN "version_level";
  DROP TYPE "public"."enum_events_level";
  DROP TYPE "public"."enum__events_v_version_level";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_events_level" AS ENUM('all', 'beginner', 'intermediate', 'advanced', 'open');
  CREATE TYPE "public"."enum__events_v_version_level" AS ENUM('all', 'beginner', 'intermediate', 'advanced', 'open');
  ALTER TABLE "events" ADD COLUMN "level" "enum_events_level";
  ALTER TABLE "_events_v" ADD COLUMN "version_level" "enum__events_v_version_level";`)
}
