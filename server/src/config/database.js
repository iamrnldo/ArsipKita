import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const url = process.env.DATABASE_URL || process.env.MYSQL_URL;
const parsed = url ? new URL(url) : null;
const configured = Boolean(url || process.env.DB_HOST);
const sslEnabled = process.env.DB_SSL === 'true' || (process.env.DB_SSL !== 'false' && Boolean(parsed || process.env.VERCEL));
const ssl = sslEnabled ? { minVersion: 'TLSv1.2', rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false', ...(process.env.DB_CA_CERT ? { ca: process.env.DB_CA_CERT.replace(/\\n/g, '\n') } : {}) } : undefined;
const cfg = {
  host: parsed?.hostname || process.env.DB_HOST || '127.0.0.1',
  port: Number(parsed?.port || process.env.DB_PORT || 3306),
  user: parsed?.username ? decodeURIComponent(parsed.username) : (process.env.DB_USER || 'root'),
  password: parsed?.password ? decodeURIComponent(parsed.password) : (process.env.DB_PASSWORD || ''),
  database: parsed?.pathname?.slice(1) ? decodeURIComponent(parsed.pathname.slice(1)) : (process.env.DB_NAME || 'tebalo_desa'),
  ...(ssl ? { ssl } : {}),
};
export const databaseConfigured = configured || !process.env.VERCEL;
const rawPool = mysql.createPool({ ...cfg, waitForConnections: true, connectionLimit: Number(process.env.DB_POOL_SIZE || 3), queueLimit: 0, charset: 'utf8mb4', dateStrings: true, connectTimeout: 10000 });

function mysqlSql(input) {
  let sql = input;
  sql = sql.replace(/COUNT\(\*\)\s+FILTER\s*\(\s*WHERE\s+direction\s*=\s*'Keluar'\s*\)\s*::int\s+AS\s+outgoing/ig, "SUM(direction='Keluar') AS outgoing");
  sql = sql.replace(/COUNT\(\*\)\s+FILTER\s*\(\s*WHERE\s+direction\s*=\s*'Masuk'\s*\)\s*::int\s+AS\s+incoming/ig, "SUM(direction='Masuk') AS incoming");
  sql = sql.replace(/COUNT\(\*\)::int/ig, 'COUNT(*)');
  sql = sql.replace(/to_char\(([^,]+),\s*'DD Mon YYYY'\)/ig, "DATE_FORMAT($1, '%d %b %Y')");
  sql = sql.replace(/::text/ig, '');
  sql = sql.replace(/::int/ig, '');
  sql = sql.replace(/ORDER\s+BY\s+([a-zA-Z_][\w.]*)(?:\s+(ASC|DESC))?\s+NULLS\s+LAST/ig, (_m, field, direction) => `ORDER BY ${field} IS NULL ASC,${field}${direction ? ' '+direction : ''}`);
  sql = sql.replace(/\bILIKE\b/ig, 'LIKE');
  sql = sql.replace(/\s+ON\s+CONFLICT\s*\(email\)\s+DO\s+NOTHING/ig, '');
  return sql;
}

/** Compatibility query interface: controllers can keep their {rows,rowCount} contract. */
export const pool = {
  async query(originalSql, originalParams = []) {
    let sql = String(originalSql).trim().replace(/;\s*$/, '');
    const returningMatch = sql.match(/\s+RETURNING\s+([\s\S]+)$/i);
    const returning = returningMatch?.[1];
    if (returning) sql = sql.slice(0, returningMatch.index).trim();
    let params = [...originalParams];
    const type = /^\s*(INSERT|UPDATE|DELETE)\b/i.exec(sql)?.[1]?.toUpperCase();
    let table = null, returnId = null, beforeDelete = null;

    if (returning && type === 'INSERT') {
      const m = sql.match(/^INSERT\s+INTO\s+([a-z_][\w]*)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i);
      if (m) {
        table = m[1];
        const columns = m[2].split(',').map(s=>s.trim().replace(/`/g,''));
        if (!columns.includes('id')) {
          returnId = crypto.randomUUID();
          sql = sql.replace(m[0], `INSERT INTO ${table} (id, ${m[2]}) VALUES ('${returnId}', ${m[3]})`);
        } else {
          const idx=columns.indexOf('id');
          returnId=params[idx];
        }
      }
    }
    if (returning && type === 'UPDATE') {
      table = /^UPDATE\s+([a-z_][\w]*)/i.exec(sql)?.[1];
      const idMatch = sql.match(/\bWHERE\s+id\s*=\s*\$(\d+)/i);
      if (idMatch) returnId = originalParams[Number(idMatch[1])-1];
    }
    if (returning && type === 'DELETE') {
      table = /^DELETE\s+FROM\s+([a-z_][\w]*)/i.exec(sql)?.[1];
      const idMatch = sql.match(/\bWHERE\s+id\s*=\s*\$(\d+)/i);
      if (idMatch) returnId = originalParams[Number(idMatch[1])-1];
      if (table && returnId !== undefined) {
        const [rows] = await rawPool.query(mysqlSql(`SELECT ${returning} FROM ${table} WHERE id = ?`), [returnId]);
        beforeDelete = rows;
      }
    }

    // MySQL supports INSERT IGNORE; use it for the idempotent bootstrap insert.
    if (/^INSERT\s+INTO\s+users/i.test(sql) && /ON\s+CONFLICT/i.test(originalSql)) sql=sql.replace(/^INSERT\s+INTO/i,'INSERT IGNORE INTO');
    const normalized = mysqlSql(sql);
    const mappedParams = [];
    const translated = normalized.replace(/\$(\d+)/g, (_match, index) => { mappedParams.push(originalParams[Number(index)-1] ?? null); return '?'; });
    const [result] = await rawPool.query(translated, mappedParams);

    if (returning) {
      if (type === 'DELETE') return { rows: beforeDelete || [], rowCount: result.affectedRows || 0 };
      if (table && returnId !== undefined && returnId !== null) {
        const [rows] = await rawPool.query(mysqlSql(`SELECT ${returning} FROM ${table} WHERE id = ?`), [returnId]);
        return { rows, rowCount: rows.length };
      }
      return { rows: [], rowCount: result.affectedRows || 0 };
    }
    if (Array.isArray(result)) return { rows: result, rowCount: result.length };
    return { rows: [], rowCount: result.affectedRows ?? 0, insertId: result.insertId };
  },
  end: () => rawPool.end(),
  on: (...args) => rawPool.on(...args),
};

export async function initializeDatabase() {
  const name = cfg.database;
  if (!name || name === 'mysql') throw new Error('DB_NAME harus menggunakan nama database project, misalnya tebalo_desa.');
  if (process.env.DB_CREATE_DATABASE === 'true' || (!process.env.VERCEL && process.env.DB_CREATE_DATABASE !== 'false')) {
    const admin = await mysql.createConnection({ ...cfg, database: 'mysql' });
    try {
      const safeName = name.replace(/`/g, '``');
      await admin.query(`CREATE DATABASE IF NOT EXISTS \`${safeName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    } finally { await admin.end(); }
  }
  const schema = "CREATE TABLE IF NOT EXISTS users (\n  id CHAR(36) NOT NULL PRIMARY KEY,\n  name VARCHAR(120) NOT NULL,\n  email VARCHAR(255) NOT NULL UNIQUE,\n  password_hash TEXT NOT NULL,\n  role VARCHAR(20) NOT NULL DEFAULT 'staff',\n  is_active TINYINT(1) NOT NULL DEFAULT 1,\n  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,\n  CONSTRAINT users_role_check CHECK (role IN ('admin','staff'))\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;\n\nCREATE TABLE IF NOT EXISTS letters (\n  id CHAR(36) NOT NULL PRIMARY KEY,\n  code VARCHAR(100) NOT NULL UNIQUE,\n  name VARCHAR(255) NOT NULL,\n  type VARCHAR(80) NOT NULL,\n  category VARCHAR(20) NOT NULL,\n  letter_date DATE NOT NULL,\n  direction VARCHAR(10) NOT NULL,\n  original_filename TEXT,\n  stored_filename TEXT,\n  mime_type TEXT,\n  file_size BIGINT,\n  secret_password_hash TEXT,\n  uploaded_by CHAR(36) NOT NULL,\n  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n  CONSTRAINT letters_category_check CHECK (category IN ('Umum','Penting','Rahasia')),\n  CONSTRAINT letters_direction_check CHECK (direction IN ('Masuk','Keluar')),\n  CONSTRAINT letters_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES users(id),\n  INDEX letters_date_idx (letter_date DESC),\n  INDEX letters_category_idx (category)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;\n\nCREATE TABLE IF NOT EXISTS village_news (\n  id CHAR(36) NOT NULL PRIMARY KEY,\n  title VARCHAR(255) NOT NULL,\n  content TEXT NOT NULL,\n  event_title VARCHAR(255),\n  event_date DATE,\n  location VARCHAR(255),\n  leader VARCHAR(180),\n  notetaker VARCHAR(180),\n  participants TEXT,\n  agenda TEXT,\n  results TEXT,\n  notes TEXT,\n  status VARCHAR(20) NOT NULL DEFAULT 'draft',\n  author_id CHAR(36) NOT NULL,\n  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,\n  image_filename TEXT,\n  image_mime VARCHAR(80),\n  CONSTRAINT village_news_status_check CHECK (status IN ('draft','published')),\n  CONSTRAINT village_news_author_id_fkey FOREIGN KEY (author_id) REFERENCES users(id),\n  INDEX village_news_status_date_idx (status,event_date DESC,created_at DESC)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;\n\nCREATE TABLE IF NOT EXISTS audit_logs (\n  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,\n  actor_id CHAR(36),\n  action VARCHAR(100) NOT NULL,\n  entity_type VARCHAR(50),\n  entity_id CHAR(36),\n  ip_address VARCHAR(45),\n  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,\n  CONSTRAINT audit_logs_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users(id)\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;\n";
  for (const statement of schema.split(/;\s*(?:\r?\n|$)/).map(s=>s.trim()).filter(Boolean)) await rawPool.query(statement);
  await rawPool.query(`CREATE TABLE IF NOT EXISTS file_uploads (id CHAR(36) PRIMARY KEY, owner_id CHAR(36) NOT NULL, filename VARCHAR(255) NOT NULL, mime_type VARCHAR(255), size BIGINT NOT NULL, chunks INT NOT NULL, status VARCHAR(16) NOT NULL DEFAULT 'pending', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX file_uploads_owner_idx(owner_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  await rawPool.query(`CREATE TABLE IF NOT EXISTS file_chunks (upload_id CHAR(36) NOT NULL, chunk_index INT NOT NULL, data MEDIUMBLOB NOT NULL, PRIMARY KEY(upload_id,chunk_index), CONSTRAINT file_chunks_upload_fkey FOREIGN KEY(upload_id) REFERENCES file_uploads(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  await seedDefaultAdmin();
}
let initialization;
export function ensureDatabase() {
  if (!databaseConfigured) { const err = new Error('Database belum dikonfigurasi. Isi DATABASE_URL atau DB_HOST, DB_USER, DB_PASSWORD, dan DB_NAME di Vercel.'); err.code = 'DATABASE_NOT_CONFIGURED'; return Promise.reject(err); }
  if (!initialization) initialization = initializeDatabase().catch(err => { initialization = null; throw err; });
  return initialization;
}

async function seedDefaultAdmin() {
  const name=process.env.BOOTSTRAP_ADMIN_NAME, email=process.env.BOOTSTRAP_ADMIN_EMAIL, password=process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if(!name||!email||!password){console.warn('Default Admin seed skipped: set BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD in server/.env.');return;}
  if(password.length<12)throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters.');
  const {rows}=await pool.query("SELECT 1 FROM users WHERE role='admin' LIMIT 1");
  if(rows.length){console.log('Admin account already exists; default Admin seed skipped.');return;}
  const hash=await bcrypt.hash(password,12);
  const id=crypto.randomUUID();
  const result=await pool.query("INSERT INTO users(id,name,email,password_hash,role) VALUES($1,$2,$3,$4,'admin') ON CONFLICT(email) DO NOTHING",[id,name,email,hash]);
  if(result.rowCount)console.log(`Default Admin account created for ${email}.`);
  else console.warn(`Default Admin seed not created: ${email} is already registered.`);
}
export async function checkDatabase(){await pool.query('SELECT 1');}
