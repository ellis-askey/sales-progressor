-- Fail the staging build if the private tables or SQL-only booking protections
-- are absent. No DDL, data access, backfill or provider work during a build.
DO $verify$
DECLARE
  item text;
  relation regclass;
  guarded text[] := ARRAY['IntroductionSideState', 'Appointment', 'AppointmentOccurrence',
                          'AppointmentGrant', 'AppointmentEvent'];
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
    WHERE e.extname = 'btree_gist' AND n.nspname IN ('public', 'extensions')
  ) THEN
    RAISE EXCEPTION 'Missing btree_gist for host availability';
  END IF;

  FOREACH item IN ARRAY guarded || ARRAY['AppointmentPolicy', 'AppointmentAvailability',
      'AppointmentConnection', 'AppointmentSync', 'AppointmentJob'] LOOP
    relation := to_regclass(format('public.%I', item));
    IF NOT EXISTS (SELECT FROM pg_class WHERE oid = relation AND relkind = 'r' AND relrowsecurity)
      OR has_table_privilege('anon', relation, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
      OR has_table_privilege('authenticated', relation, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
    THEN
      RAISE EXCEPTION 'Missing or exposed appointment table %', item;
    END IF;
    IF item = ANY(guarded) AND (
      SELECT count(*) FROM pg_trigger WHERE tgrelid = relation AND tgenabled IN ('O','A')
        AND ((tgname = 'protect_history' AND tgfoid = 'public.appointment_identity_guard()'::regprocedure)
          OR (tgname = 'validate_scope' AND tgfoid = 'public.appointment_scope_guard()'::regprocedure))
    ) <> 2 THEN
      RAISE EXCEPTION 'Missing appointment history or scope protection on %', item;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT FROM pg_constraint c JOIN pg_index i ON i.indexrelid = c.conindid
    WHERE c.conrelid = 'public."AppointmentOccurrence"'::regclass AND c.conname = 'appointment_host_time'
      AND c.contype = 'x' AND c.convalidated AND i.indisvalid AND i.indisexclusion
  ) THEN
    RAISE EXCEPTION 'Missing host overlap protection';
  END IF;
  FOREACH item IN ARRAY ARRAY['intro_vendor_scope', 'intro_purchaser_scope', 'appointment_vendor_open',
      'appointment_purchaser_open', 'appointment_one_candidate', 'appointment_one_current',
      'appointment_one_live_grant', 'appointment_one_outcome', 'appointment_policy_tsp'] LOOP
    IF NOT EXISTS (SELECT FROM pg_index WHERE indexrelid = to_regclass(format('public.%I', item))
        AND indisvalid AND indisunique AND indpred IS NOT NULL) THEN
      RAISE EXCEPTION 'Missing unique appointment index %', item;
    END IF;
  END LOOP;
END $verify$;
