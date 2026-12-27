-- AlterTable
ALTER TABLE "categories" ADD COLUMN     "name_ar" TEXT;

-- AlterTable
ALTER TABLE "statuses" ADD COLUMN     "name_ar" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "categories_name_ar_key" ON "categories"("name_ar");

-- CreateIndex
CREATE UNIQUE INDEX "statuses_name_ar_key" ON "statuses"("name_ar");

-- From here on by hand: Prisma cannot describe this rule, and it leaves it alone in later migrations.
ALTER TABLE "categories" ADD CONSTRAINT "categories_name_ar_length_check" CHECK (char_length("name_ar") BETWEEN 1 AND 24);
ALTER TABLE "statuses" ADD CONSTRAINT "statuses_name_ar_length_check" CHECK (char_length("name_ar") BETWEEN 1 AND 24);

-- The words that the web app had in a fixed list before. A row that an admin has renamed gets none:
-- the word would no longer say the same as the name.
UPDATE "categories" SET "name_ar" = "word"."ar"
FROM (VALUES
    ('10000000-0000-4000-8000-000000000001'::uuid, 'Bug', 'خطأ'),
    ('10000000-0000-4000-8000-000000000002', 'Feature', 'ميزة'),
    ('10000000-0000-4000-8000-000000000003', 'Improvement', 'تحسين'),
    ('10000000-0000-4000-8000-000000000004', 'Question', 'سؤال')
) AS "word" ("id", "name", "ar")
WHERE "categories"."id" = "word"."id" AND "categories"."name" = "word"."name";

UPDATE "statuses" SET "name_ar" = "word"."ar"
FROM (VALUES
    ('20000000-0000-4000-8000-000000000001'::uuid, 'New', 'جديد'),
    ('20000000-0000-4000-8000-000000000002', 'Under review', 'قيد المراجعة'),
    ('20000000-0000-4000-8000-000000000003', 'Planned', 'مخطط له'),
    ('20000000-0000-4000-8000-000000000004', 'In progress', 'قيد التنفيذ'),
    ('20000000-0000-4000-8000-000000000005', 'Done', 'مكتمل'),
    ('20000000-0000-4000-8000-000000000006', 'Declined', 'مرفوض')
) AS "word" ("id", "name", "ar")
WHERE "statuses"."id" = "word"."id" AND "statuses"."name" = "word"."name";
