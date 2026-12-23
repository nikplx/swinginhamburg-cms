import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Events.description moves from a localized Lexical rich-text field
 * (`events_locales.description` / `_events_v_locales.version_description`) to
 * two explicit plain-text columns, `description_de` and `description_en`.
 *
 * The old rich-text state is converted to plain text (paragraphs and hard
 * line breaks become `\n`) before the locale tables are dropped. Languages
 * that were never filled in stay empty: editors must provide both texts, and
 * the public API falls back to the other language only while they are missing.
 */

type LocaleRow = {
  _parent_id: number
  _locale: 'de' | 'en'
  value: unknown
}

function lexicalToPlainText(node: any): string {
  if (!node || typeof node !== 'object') return ''
  // Lexical state is stored as `{ root: { type: 'root', children: [...] } }`.
  if (node.root && !node.type) return lexicalToPlainText(node.root)
  if (node.type === 'text') return typeof node.text === 'string' ? node.text : ''
  if (node.type === 'linebreak') return '\n'

  const children = Array.isArray(node.children) ? node.children : []
  if (node.type === 'root' || node.type === 'list') {
    return children
      .map((child: any) => lexicalToPlainText(child))
      .filter((part: string) => part.length > 0)
      .join('\n')
  }
  if (node.type === 'listitem' && children.length > 1) {
    return children.map(lexicalToPlainText).join('\n')
  }
  return children.map(lexicalToPlainText).join('')
}

function plainTextToLexical(text: string): Record<string, unknown> {
  const paragraphs = text.split(/\r?\n/).map((line) => ({
    type: 'paragraph',
    format: '',
    indent: 0,
    version: 1,
    children: line
      ? [
          {
            type: 'text',
            text: line,
            style: '',
            detail: 0,
            format: 0,
            mode: 'normal',
            version: 1,
          },
        ]
      : [],
    direction: null,
    textStyle: '',
    textFormat: 0,
  }))

  return {
    root: {
      type: 'root',
      format: '',
      indent: 0,
      version: 1,
      children: paragraphs,
      direction: null,
    },
  }
}

async function readRows(db: MigrateUpArgs['db'], query: ReturnType<typeof sql>) {
  const result = (await db.execute(query)) as unknown as {
    rows?: Record<string, unknown>[]
  }
  return result.rows ?? []
}

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  // Add the new columns first so the old locale tables can be read and dropped.
  await db.execute(sql`
    ALTER TABLE "events" ADD COLUMN "description_de" varchar;
    ALTER TABLE "events" ADD COLUMN "description_en" varchar;
    ALTER TABLE "_events_v" ADD COLUMN "version_description_de" varchar;
    ALTER TABLE "_events_v" ADD COLUMN "version_description_en" varchar;
  `)

  const eventRows = await readRows(
    db,
    sql`SELECT "_parent_id", "_locale", "description" AS "value" FROM "events_locales" WHERE "description" IS NOT NULL;`,
  )
  for (const row of eventRows as unknown as LocaleRow[]) {
    const text = lexicalToPlainText(row.value).trim()
    if (row._locale === 'en') {
      await db.execute(sql`UPDATE "events" SET "description_en" = ${text} WHERE "id" = ${row._parent_id};`)
    } else {
      await db.execute(sql`UPDATE "events" SET "description_de" = ${text} WHERE "id" = ${row._parent_id};`)
    }
  }

  const versionRows = await readRows(
    db,
    sql`SELECT "_parent_id", "_locale", "version_description" AS "value" FROM "_events_v_locales" WHERE "version_description" IS NOT NULL;`,
  )
  for (const row of versionRows as unknown as LocaleRow[]) {
    const text = lexicalToPlainText(row.value).trim()
    if (row._locale === 'en') {
      await db.execute(
        sql`UPDATE "_events_v" SET "version_description_en" = ${text} WHERE "id" = ${row._parent_id};`,
      )
    } else {
      await db.execute(
        sql`UPDATE "_events_v" SET "version_description_de" = ${text} WHERE "id" = ${row._parent_id};`,
      )
    }
  }

  await db.execute(sql`
    DROP TABLE "events_locales" CASCADE;
    DROP TABLE "_events_v_locales" CASCADE;
  `)

  payload.logger.info(
    `[event_description_plain_text] converted ${eventRows.length} event and ${versionRows.length} version descriptions`,
  )
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "events_locales" (
  	"description" jsonb,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );

  CREATE TABLE "_events_v_locales" (
  	"version_description" jsonb,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );

  ALTER TABLE "events_locales" ADD CONSTRAINT "events_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_events_v_locales" ADD CONSTRAINT "_events_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_events_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE UNIQUE INDEX "events_locales_locale_parent_id_unique" ON "events_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "events_locales_parent_id_idx" ON "events_locales" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "_events_v_locales_locale_parent_id_unique" ON "_events_v_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_events_v_locales_parent_id_idx" ON "_events_v_locales" USING btree ("_parent_id");`)

  const eventRows = await readRows(
    db,
    sql`SELECT "id", "description_de", "description_en" FROM "events"
      WHERE "description_de" IS NOT NULL OR "description_en" IS NOT NULL;`,
  )
  for (const row of eventRows) {
    for (const locale of ['de', 'en'] as const) {
      const text = row[`description_${locale}`]
      if (typeof text !== 'string' || !text.trim()) continue
      await db.execute(sql`
        INSERT INTO "events_locales" ("description", "_locale", "_parent_id")
        VALUES (${JSON.stringify(plainTextToLexical(text))}::jsonb, ${locale}, ${row.id as number});`)
    }
  }

  const versionRows = await readRows(
    db,
    sql`SELECT "id", "version_description_de", "version_description_en" FROM "_events_v"
      WHERE "version_description_de" IS NOT NULL OR "version_description_en" IS NOT NULL;`,
  )
  for (const row of versionRows) {
    for (const locale of ['de', 'en'] as const) {
      const text = row[`version_description_${locale}`]
      if (typeof text !== 'string' || !text.trim()) continue
      await db.execute(sql`
        INSERT INTO "_events_v_locales" ("version_description", "_locale", "_parent_id")
        VALUES (${JSON.stringify(plainTextToLexical(text))}::jsonb, ${locale}, ${row.id as number});`)
    }
  }

  await db.execute(sql`
    ALTER TABLE "events" DROP COLUMN "description_de";
    ALTER TABLE "events" DROP COLUMN "description_en";
    ALTER TABLE "_events_v" DROP COLUMN "version_description_de";
    ALTER TABLE "_events_v" DROP COLUMN "version_description_en";`)
}
