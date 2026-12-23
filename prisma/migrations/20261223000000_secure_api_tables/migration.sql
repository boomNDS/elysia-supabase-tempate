-- Only the backend uses these tables. No browser-facing RLS policies.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profiles, public.rate_limit FROM PUBLIC;

-- Plain PostgreSQL installations do not have Supabase roles.
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.profiles, public.rate_limit FROM anon;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.profiles, public.rate_limit FROM authenticated;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT, INSERT, UPDATE ON public.profiles TO service_role;
  END IF;
END $$;

CREATE INDEX profiles_created_at_idx ON public.profiles (created_at);
CREATE INDEX "rate_limit_lastRequest_idx" ON public.rate_limit ("lastRequest");
