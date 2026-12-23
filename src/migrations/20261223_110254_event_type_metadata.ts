import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_events_music_style" AS ENUM('slow', 'mid', 'fast');
  CREATE TYPE "public"."enum__events_v_version_music_style" AS ENUM('slow', 'mid', 'fast');
  ALTER TABLE "events" ADD COLUMN "music_style" "enum_events_music_style";
  ALTER TABLE "events" ADD COLUMN "live_music" boolean DEFAULT false;
  ALTER TABLE "events" ADD COLUMN "festival" boolean DEFAULT false;
  ALTER TABLE "events" ADD COLUMN "beginner" boolean DEFAULT false;
  ALTER TABLE "_events_v" ADD COLUMN "version_music_style" "enum__events_v_version_music_style";
  ALTER TABLE "_events_v" ADD COLUMN "version_live_music" boolean DEFAULT false;
  ALTER TABLE "_events_v" ADD COLUMN "version_festival" boolean DEFAULT false;
  ALTER TABLE "_events_v" ADD COLUMN "version_beginner" boolean DEFAULT false;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "events" DROP COLUMN "music_style";
  ALTER TABLE "events" DROP COLUMN "live_music";
  ALTER TABLE "events" DROP COLUMN "festival";
  ALTER TABLE "events" DROP COLUMN "beginner";
  ALTER TABLE "_events_v" DROP COLUMN "version_music_style";
  ALTER TABLE "_events_v" DROP COLUMN "version_live_music";
  ALTER TABLE "_events_v" DROP COLUMN "version_festival";
  ALTER TABLE "_events_v" DROP COLUMN "version_beginner";
  DROP TYPE "public"."enum_events_music_style";
  DROP TYPE "public"."enum__events_v_version_music_style";`)
}
