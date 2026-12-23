CREATE TABLE public.audit_event (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  event jsonb NOT NULL
);
CREATE INDEX audit_event_created_at_idx ON public.audit_event(created_at);
ALTER TABLE public.audit_event ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.audit_event FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.audit_event FROM anon;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.audit_event FROM authenticated;
  END IF;
END $$;
