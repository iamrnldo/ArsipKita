-- MySQL import untuk project Desa Tebalo, Kabupaten Gresik.
-- Import into database tebalo_desa using HeidiSQL/phpMyAdmin.
SET NAMES utf8mb4;
CREATE DATABASE IF NOT EXISTS `tebalo_desa` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `tebalo_desa`;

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


-- User accounts from the supplied PostgreSQL backup. Passwords remain bcrypt hashes.
INSERT INTO users (id,name,email,password_hash,role,is_active,created_at,updated_at) VALUES
('60cbebd1-2d72-4cb4-b60f-8eb12c9585d3','Administrator Desa','admin@desatebalo.id','$2a$12$X21aiDojZ0V16m.u2Cxv0umGkQmtKKrquJlBexO651z/zrAozTSmy','admin',1,'2026-10-29 05:37:38','2026-10-29 05:37:38'),
('2ea82628-0742-48a2-bda0-19ca672e9bcb','iamrnldo','iamrnldo@gmail.com','$2a$12$J7HaDR0GKqrNOYOsPXrgL.e5ft3xkj9arQ6MBu5IEkiJP65LxvR4K','admin',1,'2026-10-29 05:38:48','2026-10-29 05:38:48'),
('d2a67a13-fd10-456d-ac08-ed290477d889','Staff','staff@gmail.com','$2a$12$CaWEIXK0HGifhLurNFKlKuV4TpgMyx8emwpKFXhJQFYWPm8YkxcGm','staff',1,'2026-10-29 05:39:32','2026-10-29 05:39:32');

-- Village news rows from the supplied PostgreSQL backup.
INSERT INTO village_news (id,title,content,event_title,event_date,location,leader,notetaker,participants,agenda,results,notes,status,author_id,created_at,updated_at,image_filename,image_mime) VALUES
('a74878de-358c-426b-9a3f-a6efc3c05970','Berita Acara Kerja Bakti','Warga melaksanakan kerja bakti lingkungan.','Kerja Bakti Desa','2026-11-20','Lingkungan Desa Tebalo','Ketua RT','Sekretaris RT','Warga setempat','Pembersihan saluran dan fasilitas umum','Hasil dicatat setelah kegiatan','Tindak lanjut pemantauan kebersihan','draft','60cbebd1-2d72-4cb4-b60f-8eb12c9585d3','2026-11-03 20:54:55','2026-11-03 20:54:55',NULL,NULL),
('3cb2e8ed-a875-48ec-abd2-483300b18b61','Berita Acara Kerja Bakti','Warga melaksanakan kerja bakti lingkungan.','Kerja Bakti Desa','2026-11-20','Lingkungan Desa Tebalo','Ketua RT','Sekretaris RT','Warga setempat','Pembersihan saluran dan fasilitas umum','Hasil dicatat setelah kegiatan','Tindak lanjut pemantauan kebersihan','draft','60cbebd1-2d72-4cb4-b60f-8eb12c9585d3','2026-11-03 21:07:35','2026-11-03 21:07:35',NULL,NULL),
('66fff7fd-bfd9-44d9-a6ab-a8691ba0a91c','Berita Acara Kerja Bakti','Warga melaksanakan kerja bakti lingkungan.','Kerja Bakti Desa','2026-11-20','Lingkungan Desa Tebalo','Ketua RT','Sekretaris RT','Warga setempat','Pembersihan saluran dan fasilitas umum','Hasil dicatat setelah kegiatan','Tindak lanjut pemantauan kebersihan','draft','60cbebd1-2d72-4cb4-b60f-8eb12c9585d3','2026-11-03 21:08:39','2026-11-03 21:08:39',NULL,NULL),
('a943da64-9214-4eef-9abc-f9f06a477551','Berita Acara Kerja Bakti','Warga melaksanakan kerja bakti lingkungan.','Kerja Bakti Desa','2026-11-20','Lingkungan Desa Tebalo','Ketua RT','Sekretaris RT','Warga setempat','Pembersihan saluran dan fasilitas umum','Hasil dicatat setelah kegiatan','Tindak lanjut pemantauan kebersihan','draft','60cbebd1-2d72-4cb4-b60f-8eb12c9585d3','2026-11-03 21:14:12','2026-11-03 21:14:12',NULL,NULL),
('919e6009-9fe5-4ce9-9421-1f372de8e189','Berita Acara Kerja Bakti','Warga melaksanakan kerja bakti lingkungan.','Kerja Bakti Desa','2026-11-20','Lingkungan Desa Tebalo','Ketua RT','Sekretaris RT','Warga setempat','Pembersihan saluran dan fasilitas umum','Hasil dicatat setelah kegiatan','Tindak lanjut pemantauan kebersihan','draft','60cbebd1-2d72-4cb4-b60f-8eb12c9585d3','2026-11-03 21:19:37','2026-11-03 21:19:37',NULL,NULL),
('e3cf7a25-7c9e-40e7-9d8e-6022d0e93918','Berita Acara Kerja Bakti','Warga melaksanakan kerja bakti lingkungan.','Kerja Bakti Desa','2026-11-20','Lingkungan Desa Tebalo','Ketua RT','Sekretaris RT','Warga setempat','Pembersihan saluran dan fasilitas umum','Hasil dicatat setelah kegiatan','Tindak lanjut pemantauan kebersihan','draft','60cbebd1-2d72-4cb4-b60f-8eb12c9585d3','2026-11-03 21:22:23','2026-11-03 21:22:23',NULL,NULL),
('51b35986-fbf9-4aab-aad4-18977fe85744','Berita Acara Kerja Bakti','Warga melaksanakan kerja bakti lingkungan.','Kerja Bakti Desa','2026-11-20','Lingkungan Desa Tebalo','Ketua RT','Sekretaris RT','Warga setempat','Pembersihan saluran dan fasilitas umum','Hasil dicatat setelah kegiatan','Tindak lanjut pemantauan kebersihan','draft','60cbebd1-2d72-4cb4-b60f-8eb12c9585d3','2026-11-03 21:24:39','2026-11-03 21:24:39',NULL,NULL),
('1c5d6066-51fa-40d6-87a5-0abc5c91345c','Berita Acara Kerja Bakti','Warga melaksanakan kerja bakti lingkungan.','Kerja Bakti Desa','2026-11-20','Lingkungan Desa Tebalo','Ketua RT','Sekretaris RT','Warga setempat','Pembersihan saluran dan fasilitas umum','Hasil dicatat setelah kegiatan','Tindak lanjut pemantauan kebersihan','draft','60cbebd1-2d72-4cb4-b60f-8eb12c9585d3','2026-11-03 21:31:44','2026-11-03 21:31:44',NULL,NULL);

-- letters and audit_logs were empty in the supplied backup.
