import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_events_category" AS ENUM('festival', 'workshop', 'other');
  CREATE TYPE "public"."enum__events_v_version_category" AS ENUM('festival', 'workshop', 'other');
  ALTER TABLE "events" ADD COLUMN "category" "enum_events_category" DEFAULT 'other';
  ALTER TABLE "_events_v" ADD COLUMN "version_category" "enum__events_v_version_category" DEFAULT 'other';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "events" DROP COLUMN "category";
  ALTER TABLE "_events_v" DROP COLUMN "version_category";
  DROP TYPE "public"."enum_events_category";
  DROP TYPE "public"."enum__events_v_version_category";`)
}
