DO $verify$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger t
    JOIN pg_attribute a ON a.attrelid=t.tgrelid
    WHERE t.tgrelid='"PropertyTransaction"'::regclass
      AND t.tgname='transaction_client_fee_assignment'
      AND t.tgenabled IN ('O','A') AND t.tgtype=23
      AND t.tgfoid='capture_client_fee_terms()'::regprocedure
      AND a.attname='clientFeeTerms' AND a.atttypid='jsonb'::regtype
      AND a.attnum=ANY(t.tgattr)
      AND (SELECT count(*) FROM pg_attribute k WHERE k.attrelid=t.tgrelid
        AND k.attname IN ('agencyId','progressionBusinessId') AND k.attnum=ANY(t.tgattr))=2
  ) THEN
    RAISE EXCEPTION 'Client pricing capture is absent or disabled. Stop rollout.';
  END IF;
END $verify$;
