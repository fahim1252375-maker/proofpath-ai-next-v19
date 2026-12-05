ALTER TABLE opportunity_reviews DROP CONSTRAINT IF EXISTS opportunity_reviews_reviewer_id_fkey;
ALTER TABLE opportunity_reviews ALTER COLUMN reviewer_id DROP NOT NULL;
ALTER TABLE opportunity_reviews ADD CONSTRAINT opportunity_reviews_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE SET NULL;
