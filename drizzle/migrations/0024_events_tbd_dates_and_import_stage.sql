ALTER TABLE public.events ADD COLUMN date_label text;
ALTER TABLE public.events ALTER COLUMN start_date DROP NOT NULL;
ALTER TABLE public.events ADD CONSTRAINT events_date_required CHECK (start_date IS NOT NULL OR nullif(trim(date_label), '') IS NOT NULL);
COMMENT ON COLUMN public.events.date_label IS 'Month/year and TBD wording when exact event dates are not confirmed. Cleared when start_date is set.';
CREATE TABLE public.event_import_stage (name text NOT NULL, start_date date, end_date date, date_label text, source_sheet text NOT NULL);
ALTER TABLE public.event_import_stage ENABLE ROW LEVEL SECURITY;
DO $migration$
DECLARE n text; d text;
BEGIN
  FOREACH n IN ARRAY ARRAY['shop_catalog','shop_event'] LOOP
    SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname=n;
    d := replace(d, '''end_date'', e.end_date,', '''end_date'', e.end_date, ''date_label'', e.date_label,');
    d := replace(d, 'coalesce(e.end_date, e.start_date) >= current_date', '(coalesce(e.end_date, e.start_date) IS NULL OR coalesce(e.end_date, e.start_date) >= current_date)');
    EXECUTE d;
  END LOOP;
END $migration$;