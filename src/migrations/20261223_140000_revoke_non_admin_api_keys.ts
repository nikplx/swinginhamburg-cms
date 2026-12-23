import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** Only admins may use API keys from now on. No schema change, so no snapshot. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   UPDATE "users" SET "enable_a_p_i_key" = false, "api_key" = NULL, "api_key_index" = NULL
   WHERE "role" <> 'admin';`)
}

/** Revoked keys cannot be restored. */
export async function down(_: MigrateDownArgs): Promise<void> {}
