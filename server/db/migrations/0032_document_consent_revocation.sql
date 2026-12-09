ALTER TABLE document_extractions DROP CONSTRAINT IF EXISTS document_extractions_status_check;
ALTER TABLE document_extractions ADD CONSTRAINT document_extractions_status_check CHECK(status IN ('queued','processing','needs_confirmation','confirmed','manual_required','failed','revoked'));
