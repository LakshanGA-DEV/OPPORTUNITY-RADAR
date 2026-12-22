-- Unprivileged role used for every query on private student data (see src/db/client.ts: withUser).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'radar_student') THEN
    CREATE ROLE radar_student NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN EXECUTE format('GRANT radar_student TO %I', current_user); END $$;--> statement-breakpoint
DO $$ BEGIN EXECUTE format('GRANT USAGE ON SCHEMA %I TO radar_student', current_schema()); END $$;--> statement-breakpoint
GRANT SELECT ON opportunities, opportunity_sources, sources, categories TO radar_student;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles, saved_opportunities, applications, application_events, checklist_items, notifications TO radar_student;--> statement-breakpoint
CREATE POLICY catalogue_read ON opportunities FOR SELECT TO radar_student USING (verification_status <> 'rejected');--> statement-breakpoint
CREATE POLICY provenance_read ON opportunity_sources FOR SELECT TO radar_student USING (true);--> statement-breakpoint
CREATE POLICY sources_read ON sources FOR SELECT TO radar_student USING (true);--> statement-breakpoint
CREATE POLICY categories_read ON categories FOR SELECT TO radar_student USING (true);--> statement-breakpoint
-- The audit trail is append-only. The one permitted change is clearing the actor when an account is deleted.
CREATE FUNCTION audit_log_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.actor_id IS NULL
     AND (NEW.id, NEW.action, NEW.target_type, NEW.target_id, NEW.details, NEW.created_at)
       = (OLD.id, OLD.action, OLD.target_type, OLD.target_id, OLD.details, OLD.created_at) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_log is append-only';
END $$;--> statement-breakpoint
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log FOR EACH ROW EXECUTE FUNCTION audit_log_guard();
