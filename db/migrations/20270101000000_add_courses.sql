-- migrate:up
-- Courses: same fields as certifications. Idempotent because production
-- migrations are applied by hand (schema_migrations is empty).
CREATE TABLE IF NOT EXISTS courses (
    id SERIAL PRIMARY KEY,
    profile_id BIGINT NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    start_date DATE,
    end_date DATE,
    institute_name VARCHAR(255),
    certificate_pdf VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP,
    hide_on_website BOOLEAN DEFAULT FALSE,
    CONSTRAINT fk_profile_course FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_courses_profile_id ON courses(profile_id);

-- migrate:down
DROP TABLE IF EXISTS courses;
