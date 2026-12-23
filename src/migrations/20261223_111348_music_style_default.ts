import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "events" ALTER COLUMN "music_style" SET DEFAULT 'mid';
  ALTER TABLE "_events_v" ALTER COLUMN "version_music_style" SET DEFAULT 'mid';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "events" ALTER COLUMN "music_style" DROP DEFAULT;
  ALTER TABLE "_events_v" ALTER COLUMN "version_music_style" DROP DEFAULT;`)
}
