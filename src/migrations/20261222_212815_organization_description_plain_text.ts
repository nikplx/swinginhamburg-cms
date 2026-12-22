import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Organizations.description moves from a localized Lexical rich-text field
 * (`organizations_locales.description`) to two explicit plain-text columns,
 * `description_de` and `description_en`.
 *
 * Existing Lexical state is converted to plain text (paragraphs and hard line
 * breaks become `\n`) before the locale table is dropped. Organizations
 * without a description in one language get an empty string for now; the
 * admin requires both fields on save.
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
    return children.map((child: any) => lexicalToPlainText(child)).join('\n')
  }
  return children.map((child: any) => lexicalToPlainText(child)).join('')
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
  await db.execute(sql`
    ALTER TABLE "organizations" ADD COLUMN "description_de" varchar;
    ALTER TABLE "organizations" ADD COLUMN "description_en" varchar;
  `)

  const rows = await readRows(
    db,
    sql`SELECT "_parent_id", "_locale", "description" AS "value" FROM "organizations_locales" WHERE "description" IS NOT NULL;`,
  )
  for (const row of rows as unknown as LocaleRow[]) {
    const text = lexicalToPlainText(row.value).trim()
    if (row._locale === 'en') {
      await db.execute(
        sql`UPDATE "organizations" SET "description_en" = ${text} WHERE "id" = ${row._parent_id};`,
      )
    } else {
      await db.execute(
        sql`UPDATE "organizations" SET "description_de" = ${text} WHERE "id" = ${row._parent_id};`,
      )
    }
  }

  await db.execute(sql`
    UPDATE "organizations" SET "description_de" = '' WHERE "description_de" IS NULL;
    UPDATE "organizations" SET "description_en" = '' WHERE "description_en" IS NULL;
    ALTER TABLE "organizations" ALTER COLUMN "description_de" SET NOT NULL;
    ALTER TABLE "organizations" ALTER COLUMN "description_en" SET NOT NULL;
    DROP TABLE "organizations_locales" CASCADE;
  `)

  payload.logger.info(
    `[organization_description_plain_text] converted ${rows.length} organization descriptions`,
  )
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE "organizations_locales" (
      "description" jsonb,
      "id" serial PRIMARY KEY NOT NULL,
      "_locale" "_locales" NOT NULL,
      "_parent_id" integer NOT NULL
    );
    ALTER TABLE "organizations_locales" ADD CONSTRAINT "organizations_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
    CREATE UNIQUE INDEX "organizations_locales_locale_parent_id_unique" ON "organizations_locales" USING btree ("_locale","_parent_id");
    CREATE INDEX "organizations_locales_parent_id_idx" ON "organizations_locales" USING btree ("_parent_id");
  `)

  const rows = await readRows(
    db,
    sql`SELECT "id", "description_de", "description_en" FROM "organizations"
      WHERE "description_de" IS NOT NULL OR "description_en" IS NOT NULL;`,
  )
  for (const row of rows) {
    for (const locale of ['de', 'en'] as const) {
      const text = row[`description_${locale}`]
      if (typeof text !== 'string' || !text.trim()) continue
      await db.execute(sql`
        INSERT INTO "organizations_locales" ("description", "_locale", "_parent_id")
        VALUES (${JSON.stringify(plainTextToLexical(text))}::jsonb, ${locale}, ${row.id as number});`)
    }
  }

  await db.execute(sql`
    ALTER TABLE "organizations" DROP COLUMN "description_de";
    ALTER TABLE "organizations" DROP COLUMN "description_en";
  `)
}
