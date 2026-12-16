CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'staff',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT users_role_check CHECK (role IN ('admin','staff'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS letters (
  id CHAR(36) NOT NULL PRIMARY KEY,
  code VARCHAR(100) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(80) NOT NULL,
  category VARCHAR(20) NOT NULL,
  letter_date DATE NOT NULL,
  direction VARCHAR(10) NOT NULL,
  original_filename TEXT,
  stored_filename TEXT,
  mime_type TEXT,
  file_size BIGINT,
  secret_password_hash TEXT,
  uploaded_by CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT letters_category_check CHECK (category IN ('Umum','Penting','Rahasia')),
  CONSTRAINT letters_direction_check CHECK (direction IN ('Masuk','Keluar')),
  CONSTRAINT letters_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES users(id),
  INDEX letters_date_idx (letter_date DESC),
  INDEX letters_category_idx (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS village_news (
  id CHAR(36) NOT NULL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  event_title VARCHAR(255),
  event_date DATE,
  location VARCHAR(255),
  leader VARCHAR(180),
  notetaker VARCHAR(180),
  participants TEXT,
  agenda TEXT,
  results TEXT,
  notes TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  author_id CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  image_filename TEXT,
  image_mime VARCHAR(80),
  CONSTRAINT village_news_status_check CHECK (status IN ('draft','published')),
  CONSTRAINT village_news_author_id_fkey FOREIGN KEY (author_id) REFERENCES users(id),
  INDEX village_news_status_date_idx (status,event_date DESC,created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actor_id CHAR(36),
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50),
  entity_id CHAR(36),
  ip_address VARCHAR(45),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT audit_logs_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
