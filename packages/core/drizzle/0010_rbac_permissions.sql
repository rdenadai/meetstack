-- MeetStack v0.2.x — Fase 1B.3: RBAC & Permissions (Additive Migration)
-- Creates roles, permissions, role_permissions, user_roles with referential
-- integrity, idempotent system role & permission seeds, and safe backfill of
-- existing users.role without granting admin to non-admin users.

CREATE TABLE IF NOT EXISTS "roles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "display_name" text NOT NULL,
  "description" text,
  "is_system" boolean DEFAULT false NOT NULL,
  "scope_type" text DEFAULT 'global' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "roles_slug_lowercase" CHECK ("slug" = lower("slug")),
  CONSTRAINT "roles_scope_type_valid" CHECK ("scope_type" IN ('global', 'workspace', 'session'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "roles_is_system_idx" ON "roles" USING btree ("is_system");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "permissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "key" text NOT NULL UNIQUE,
  "module" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "is_system" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "permissions_key_lowercase" CHECK ("key" = lower("key"))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "permissions_module_idx" ON "permissions" USING btree ("module");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "role_permissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "role_id" uuid NOT NULL REFERENCES "roles"("id") ON DELETE cascade,
  "permission_id" uuid NOT NULL REFERENCES "permissions"("id") ON DELETE cascade,
  "granted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "granted_by" uuid REFERENCES "users"("id") ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "role_permissions_role_id_permission_id_unique" ON "role_permissions" USING btree ("role_id", "permission_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "role_permissions_role_idx" ON "role_permissions" USING btree ("role_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_roles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "role_id" uuid NOT NULL REFERENCES "roles"("id") ON DELETE cascade,
  "workspace_id" text DEFAULT 'global' NOT NULL,
  "assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
  "assigned_by" uuid REFERENCES "users"("id") ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_roles_user_role_workspace_unique" ON "user_roles" USING btree ("user_id", "role_id", "workspace_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_roles_user_idx" ON "user_roles" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_roles_role_idx" ON "user_roles" USING btree ("role_id");
--> statement-breakpoint
INSERT INTO "roles" ("slug", "display_name", "description", "is_system", "scope_type")
VALUES
  ('admin', 'ADMIN', 'Full platform administration, IAM, RBAC, settings, and modules', true, 'global'),
  ('organizer', 'ORGANIZER', 'Creates, manages, and operates event activities and exports results', true, 'workspace'),
  ('host', 'HOST', 'Operates live presentations, quizzes, raffles, and mascot races within session scope', true, 'session'),
  ('moderator', 'MODERATOR', 'Moderates Q&A, word clouds, and raffle registrations within session scope', true, 'session'),
  ('viewer', 'VIEWER', 'Read-only access to presentations and result exports', true, 'workspace')
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description", "is_system")
VALUES
  ('users.read', 'IAM & Users', 'List and inspect user accounts', true),
  ('users.manage', 'IAM & Users', 'Create, update, activate/disable, reset password, and revoke sessions', true),
  ('roles.read', 'IAM & Roles', 'Inspect roles and permission catalog', true),
  ('roles.manage', 'IAM & Roles', 'Create/update/delete custom roles and manage role assignments', true),
  ('audit.read', 'Audit', 'Read administrative audit logs and internal metrics', true),
  ('settings.manage', 'System', 'Manage global/workspace settings, SMTP, and URLs', true),
  ('modules.manage', 'System', 'Enable/disable modules, feature flags, and kill switches', true),
  ('presentations.create', 'Presentations', 'Create/import presentation decks and start sessions', true),
  ('presentations.read', 'Presentations', 'Read decks, session history, and configuration', true),
  ('presentations.update', 'Presentations', 'Edit slides, speaker notes, and deck links', true),
  ('presentations.delete', 'Presentations', 'Delete decks or end/delete sessions', true),
  ('presentations.operate', 'Presentations', 'Operate stage: navigate, blackout, pointer, timer, links, polls', true),
  ('presentations.moderate', 'Presentations', 'Moderate Q&A questions (publish, highlight, answer, dismiss)', true),
  ('quiz.create', 'Live Quiz', 'Create and duplicate quizzes and questions', true),
  ('quiz.manage', 'Live Quiz', 'Edit, publish, archive, delete quizzes and sessions', true),
  ('quiz.operate', 'Live Quiz', 'Run live quiz sessions, reveal answers, and control podium', true),
  ('wordcloud.manage', 'Word Cloud', 'Create, edit, publish, archive, and delete word clouds', true),
  ('wordcloud.moderate', 'Word Cloud', 'Moderate/merge terms and control live word cloud submissions', true),
  ('raffle.manage', 'Live Draw', 'Create/configure raffles and manage registrations', true),
  ('raffle.operate', 'Live Draw', 'Execute CSPRNG draw and reveal winners on stage', true),
  ('racer.manage', 'Mascot Racer', 'Create, edit, and delete mascot races', true),
  ('racer.operate', 'Mascot Racer', 'Start ready check, race countdown, and round controls', true),
  ('crm.manage', 'CRM', 'Access and manage CRM contacts, organizations, sponsorships, and CSV', true),
  ('results.export', 'Export', 'Export results, leaderboards, winners, and reports', true),
  ('public.participate', 'Public', 'Join via QR code and participate in public session interactions', true)
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
-- ADMIN: all 25 permissions
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."slug" = 'admin'
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- ORGANIZER: exact RBAC_MATRIX.md grants (no IAM/settings/modules/CRM)
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."key" IN (
  'presentations.create', 'presentations.read', 'presentations.update',
  'presentations.delete', 'presentations.operate', 'presentations.moderate',
  'quiz.create', 'quiz.manage', 'quiz.operate',
  'wordcloud.manage', 'wordcloud.moderate',
  'raffle.manage', 'raffle.operate',
  'racer.manage', 'racer.operate',
  'results.export', 'public.participate'
)
WHERE r."slug" = 'organizer'
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- HOST: exact RBAC_MATRIX.md grants
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."key" IN (
  'presentations.read', 'presentations.operate', 'presentations.moderate',
  'quiz.operate', 'wordcloud.moderate',
  'raffle.operate', 'racer.operate', 'public.participate'
)
WHERE r."slug" = 'host'
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- MODERATOR: exact RBAC_MATRIX.md grants
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."key" IN (
  'presentations.read', 'presentations.moderate',
  'wordcloud.moderate', 'raffle.manage', 'public.participate'
)
WHERE r."slug" = 'moderator'
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- VIEWER: exact RBAC_MATRIX.md grants
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."key" IN (
  'presentations.read', 'results.export', 'public.participate'
)
WHERE r."slug" = 'viewer'
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- Safe backfill of existing users into user_roles (never elevates non-admin users to admin)
INSERT INTO "user_roles" ("user_id", "role_id", "workspace_id")
SELECT u."id", r."id", 'global'
FROM "users" u
JOIN "roles" r ON r."slug" = CASE
  WHEN lower(u."role") IN ('admin', 'organizer', 'host', 'moderator', 'viewer') THEN lower(u."role")
  ELSE 'viewer'
END
ON CONFLICT ("user_id", "role_id", "workspace_id") DO NOTHING;
