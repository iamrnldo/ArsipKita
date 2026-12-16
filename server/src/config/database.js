import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const cfg = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'tebalo_desa',
};
const rawPool = mysql.createPool({ ...cfg, waitForConnections: true, connectionLimit: 12, queueLimit: 0, charset: 'utf8mb4', dateStrings: true });

function mysqlSql(input) {
  let sql = input;
  sql = sql.replace(/COUNT\(\*\)\s+FILTER\s*\(\s*WHERE\s+direction\s*=\s*'Keluar'\s*\)\s*::int\s+AS\s+outgoing/ig, "SUM(direction='Keluar') AS outgoing");
  sql = sql.replace(/COUNT\(\*\)\s+FILTER\s*\(\s*WHERE\s+direction\s*=\s*'Masuk'\s*\)\s*::int\s+AS\s+incoming/ig, "SUM(direction='Masuk') AS incoming");
  sql = sql.replace(/COUNT\(\*\)::int/ig, 'COUNT(*)');
  sql = sql.replace(/to_char\(([^,]+),\s*'DD Mon YYYY'\)/ig, "DATE_FORMAT($1, '%d %b %Y')");
  sql = sql.replace(/::text/ig, '');
  sql = sql.replace(/::int/ig, '');
  sql = sql.replace(/\s+NULLS\s+LAST/ig, ' IS NULL ASC');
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
  // Laragon's local root account can create the database. If it already exists, this is harmless.
  const admin = await mysql.createConnection({ host: cfg.host, port: cfg.port, user: cfg.user, password: cfg.password, database: 'mysql', charset: 'utf8mb4', dateStrings: true });
  try {
    const safeName = name.replace(/`/g, '``');
    await admin.query(`CREATE DATABASE IF NOT EXISTS \`${safeName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally { await admin.end(); }
  const here = path.dirname(fileURLToPath(import.meta.url));
  const schema = await fs.readFile(path.join(here, 'schema.sql'), 'utf8');
  for (const statement of schema.split(/;\s*(?:\r?\n|$)/).map(s=>s.trim()).filter(Boolean)) await rawPool.query(statement);
  console.log('MySQL schema checked/applied successfully.');
  await seedDefaultAdmin();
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
