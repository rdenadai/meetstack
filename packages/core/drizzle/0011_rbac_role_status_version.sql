ALTER TABLE "roles" ADD COLUMN "status" text NOT NULL DEFAULT 'active';
ALTER TABLE "roles" ADD COLUMN "version" integer NOT NULL DEFAULT 1;
ALTER TABLE "roles" ADD COLUMN "icon" text;
ALTER TABLE "roles" ADD COLUMN "color" text;
ALTER TABLE "roles" ADD CONSTRAINT "roles_status_valid" CHECK ("roles"."status" IN ('active', 'disabled'));
ALTER TABLE "roles" ADD CONSTRAINT "roles_version_valid" CHECK ("roles"."version" >= 1);
