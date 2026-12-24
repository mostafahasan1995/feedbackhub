-- For the search inside title and description. The owner of a database may create this extension.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "comment_status" AS ENUM ('visible', 'pending');

-- CreateEnum
CREATE TYPE "status_color" AS ENUM ('blue', 'amber', 'violet', 'pink', 'green', 'teal', 'grey');

-- CreateTable
CREATE TABLE "comments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "request_id" UUID NOT NULL,
    "author_id" UUID,
    "body" TEXT NOT NULL,
    "status" "comment_status" NOT NULL DEFAULT 'visible',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category_id" UUID NOT NULL,
    "status_id" UUID NOT NULL,
    "author_id" UUID,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "votes" (
    "request_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "votes_pkey" PRIMARY KEY ("request_id","user_id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "statuses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "color" "status_color" NOT NULL,
    "progress" INTEGER,

    CONSTRAINT "statuses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "comments_request_id_created_at_id_idx" ON "comments"("request_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "comments_author_id_idx" ON "comments"("author_id");

-- CreateIndex
CREATE INDEX "requests_pinned_created_at_id_idx" ON "requests"("pinned" DESC, "created_at" DESC, "id");

-- CreateIndex
CREATE INDEX "requests_category_id_idx" ON "requests"("category_id");

-- CreateIndex
CREATE INDEX "requests_status_id_idx" ON "requests"("status_id");

-- CreateIndex
CREATE INDEX "requests_author_id_created_at_idx" ON "requests"("author_id", "created_at");

-- CreateIndex
CREATE INDEX "requests_search_idx" ON "requests" USING GIN ("title" gin_trgm_ops, "description" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "votes_user_id_idx" ON "votes"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "statuses_name_key" ON "statuses"("name");

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "statuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votes" ADD CONSTRAINT "votes_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votes" ADD CONSTRAINT "votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- From here on by hand: Prisma cannot describe these rules, and it leaves them alone in later migrations.
ALTER TABLE "categories" ADD CONSTRAINT "categories_name_length_check" CHECK (char_length("name") BETWEEN 1 AND 24);
ALTER TABLE "statuses" ADD CONSTRAINT "statuses_name_length_check" CHECK (char_length("name") BETWEEN 1 AND 24);
ALTER TABLE "statuses" ADD CONSTRAINT "statuses_progress_check" CHECK ("progress" BETWEEN 0 AND 100);
ALTER TABLE "requests" ADD CONSTRAINT "requests_title_length_check" CHECK (char_length("title") BETWEEN 8 AND 90);
ALTER TABLE "requests" ADD CONSTRAINT "requests_description_length_check" CHECK (char_length("description") BETWEEN 20 AND 1200);
ALTER TABLE "comments" ADD CONSTRAINT "comments_body_length_check" CHECK (char_length("body") BETWEEN 1 AND 600);

-- At most one default status.
CREATE UNIQUE INDEX "statuses_one_default_idx" ON "statuses"("is_default") WHERE "is_default";

-- The rows that every installation starts with. Fixed ids, so the seed and the tests can name them.
INSERT INTO "categories" ("id", "name", "sort_order") VALUES
    ('10000000-0000-4000-8000-000000000001', 'Bug', 1),
    ('10000000-0000-4000-8000-000000000002', 'Feature', 2),
    ('10000000-0000-4000-8000-000000000003', 'Improvement', 3),
    ('10000000-0000-4000-8000-000000000004', 'Question', 4);

INSERT INTO "statuses" ("id", "name", "sort_order", "is_default", "color", "progress") VALUES
    ('20000000-0000-4000-8000-000000000001', 'New', 1, true, 'blue', 0),
    ('20000000-0000-4000-8000-000000000002', 'Under review', 2, false, 'amber', 25),
    ('20000000-0000-4000-8000-000000000003', 'Planned', 3, false, 'violet', 50),
    ('20000000-0000-4000-8000-000000000004', 'In progress', 4, false, 'pink', 75),
    ('20000000-0000-4000-8000-000000000005', 'Done', 5, false, 'green', 100),
    ('20000000-0000-4000-8000-000000000006', 'Declined', 6, false, 'grey', NULL);
