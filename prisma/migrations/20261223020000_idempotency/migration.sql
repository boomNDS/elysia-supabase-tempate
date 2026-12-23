CREATE TABLE public.mutation_receipt (
  scope text PRIMARY KEY,
  fingerprint text NOT NULL,
  result jsonb,
  expires_at timestamptz NOT NULL
);
CREATE INDEX mutation_receipt_expires_at_idx ON public.mutation_receipt(expires_at);
ALTER TABLE public.mutation_receipt ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mutation_receipt FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.mutation_receipt FROM anon;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.mutation_receipt FROM authenticated;
  END IF;
END $$;
