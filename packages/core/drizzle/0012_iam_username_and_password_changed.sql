-- MeetStack IAM Identity & Credentials 2.0
-- Add username, username_normalized, and password_changed_at to users table

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "username" varchar(32);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "username_normalized" varchar(32);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_changed_at" timestamptz;

DO $$
DECLARE
  rec RECORD;
  base_slug text;
  candidate text;
  suffix int;
BEGIN
  FOR rec IN
    SELECT id, name, email
    FROM "users"
    WHERE "username_normalized" IS NULL OR "username" IS NULL
    ORDER BY "created_at" ASC, "id" ASC
  LOOP
    base_slug := lower(regexp_replace(split_part(coalesce(rec.email, ''), '@', 1), '[^a-z0-9._-]+', '.', 'g'));
    base_slug := regexp_replace(base_slug, '^[._-]+|[._-]+$', '', 'g');
    IF length(base_slug) < 3 THEN
      base_slug := lower(regexp_replace(coalesce(rec.name, 'user'), '[^a-z0-9._-]+', '.', 'g'));
      base_slug := regexp_replace(base_slug, '^[._-]+|[._-]+$', '', 'g');
    END IF;
    IF length(base_slug) < 3 THEN
      base_slug := rpad(coalesce(nullif(base_slug, ''), 'user'), 3, '0');
    END IF;
    IF base_slug !~ '^[a-z0-9]' THEN
      base_slug := 'u' || base_slug;
    END IF;
    base_slug := left(base_slug, 32);

    candidate := base_slug;
    suffix := 2;
    WHILE EXISTS (SELECT 1 FROM "users" WHERE "username_normalized" = candidate AND "id" <> rec.id) LOOP
      candidate := left(base_slug, 32 - length(suffix::text)) || suffix::text;
      suffix := suffix + 1;
    END LOOP;

    UPDATE "users"
    SET "username" = candidate,
        "username_normalized" = candidate
    WHERE "id" = rec.id;
  END LOOP;
END $$;

ALTER TABLE "users" ALTER COLUMN "username" SET NOT NULL;
ALTER TABLE "users" ALTER COLUMN "username_normalized" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "users_username_normalized_unique" ON "users" ("username_normalized");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_username_format'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_username_format"
      CHECK ("username_normalized" ~ '^[a-z0-9][a-z0-9._-]{2,31}$');
  END IF;
END $$;
