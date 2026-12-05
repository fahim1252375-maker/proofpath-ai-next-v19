ALTER TABLE catalogue_import_bundle_files DROP CONSTRAINT catalogue_import_bundle_files_file_type_check;
ALTER TABLE catalogue_import_bundle_files ADD CONSTRAINT catalogue_import_bundle_files_file_type_check CHECK (file_type IN ('institutions','programmes','scholarships','tracks','cycles','destinations','funding','eligibility','equivalencies','requirements','routes','deadlines'));
