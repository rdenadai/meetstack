-- MeetStack v0.2.x — Fase 1B.2: Identity & Authentication Foundation (Additive Migration)
-- Creates users, auth_sessions, password_reset_tokens, iam_audit_logs, and system_bootstrap.

CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "email" text NOT NULL,
  "email_normalized" text NOT NULL,
  "password_hash" text NOT NULL,
  "role" text NOT NULL DEFAULT 'viewer',
  "avatar_key" text,
  "status" text NOT NULL DEFAULT 'active',
  "must_change_password" boolean NOT NULL DEFAULT false,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "last_login_at" timestamp with time zone,
  CONSTRAINT "users_status_check" CHECK ("status" IN ('active', 'disabled', 'locked')),
  CONSTRAINT "users_role_check" CHECK ("role" IN ('admin', 'organizer', 'host', 'moderator', 'viewer'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "users_email_normalized_unique" ON "users" ("email_normalized");
CREATE INDEX IF NOT EXISTS "users_status_idx" ON "users" ("status");

CREATE TABLE IF NOT EXISTS "auth_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" varchar(64) NOT NULL,
  "csrf_secret" text NOT NULL,
  "ip_address" text,
  "user_agent" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "last_seen_at" timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "revoked_reason" text
);

CREATE UNIQUE INDEX IF NOT EXISTS "auth_sessions_token_hash_unique" ON "auth_sessions" ("token_hash");
CREATE INDEX IF NOT EXISTS "auth_sessions_user_revoked_idx" ON "auth_sessions" ("user_id", "revoked_at");
CREATE INDEX IF NOT EXISTS "auth_sessions_expires_at_idx" ON "auth_sessions" ("expires_at");

CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" varchar(64) NOT NULL,
  "issued_by" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "used_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "password_reset_tokens_issuer_check" CHECK ("issued_by" IN ('self_smtp', 'admin_reset', 'cli_recovery'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "password_reset_tokens_token_hash_unique" ON "password_reset_tokens" ("token_hash");
CREATE INDEX IF NOT EXISTS "password_reset_tokens_user_idx" ON "password_reset_tokens" ("user_id");

CREATE TABLE IF NOT EXISTS "iam_audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "actor_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "actor_role" text NOT NULL,
  "action" text NOT NULL,
  "target_type" text NOT NULL,
  "target_id" text,
  "workspace_id" text,
  "ip_address" text,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "iam_audit_logs_created_at_idx" ON "iam_audit_logs" ("created_at");
CREATE INDEX IF NOT EXISTS "iam_audit_logs_actor_idx" ON "iam_audit_logs" ("actor_user_id");
CREATE INDEX IF NOT EXISTS "iam_audit_logs_action_idx" ON "iam_audit_logs" ("action");

CREATE TABLE IF NOT EXISTS "system_bootstrap" (
  "id" integer PRIMARY KEY NOT NULL,
  "completed_at" timestamp with time zone NOT NULL DEFAULT now(),
  "initial_admin_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  CONSTRAINT "system_bootstrap_singleton_check" CHECK ("id" = 1)
);
