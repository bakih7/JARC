-- JobHub backend upgrade 1.1.0
-- Run once against the existing jobfinder database.
-- Existing tables and records are preserved.

CREATE TABLE IF NOT EXISTS saved_jobs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  applicant_id INT UNSIGNED NOT NULL,
  job_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_saved_job (applicant_id, job_id),
  CONSTRAINT fk_saved_jobs_applicant
    FOREIGN KEY (applicant_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_jobs_job
    FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);
