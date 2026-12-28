-- JobHub backend upgrade 1.2.0
-- Run once against the existing jobfinder database.
-- Existing tables and records are preserved.

CREATE TABLE IF NOT EXISTS interviews (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_id INT UNSIGNED NOT NULL,
  scheduled_by INT UNSIGNED NOT NULL,
  scheduled_at DATETIME NOT NULL,
  interview_type ENUM('video', 'phone', 'in_person') NOT NULL DEFAULT 'video',
  location_or_link VARCHAR(500),
  notes TEXT,
  status ENUM('scheduled', 'completed', 'cancelled') NOT NULL DEFAULT 'scheduled',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_interviews_application
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE,
  CONSTRAINT fk_interviews_scheduled_by
    FOREIGN KEY (scheduled_by) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_interviews_application (application_id),
  INDEX idx_interviews_scheduled_at (scheduled_at)
);
