-- Existing outings retain their competition workflow.
ALTER TABLE outings
  ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'competition';
ALTER TABLE outings
  ADD CONSTRAINT outings_mode_check CHECK (mode IN ('competition', 'gallery'));
