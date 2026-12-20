'use strict';
// Azure SQL access. In Azure the app signs in with its managed identity; SQL_USER/SQL_PASSWORD are only for local testing.
const fs = require('fs');
const path = require('path');
const sql = require('mssql');

const config = {
  server: process.env.SQL_SERVER,
  database: process.env.SQL_DATABASE,
  port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined,
  options: { encrypt: true, trustServerCertificate: !!process.env.SQL_USER },
  pool: { max: 8, min: 0, idleTimeoutMillis: 30000 },
  connectionTimeout: 90000, // a paused serverless database can take a minute to resume
  requestTimeout: 30000,
};
if (process.env.SQL_USER) { config.user = process.env.SQL_USER; config.password = process.env.SQL_PASSWORD; }
else config.authentication = { type: 'azure-active-directory-default', options: {} };

let poolPromise;
function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(config).connect().catch((err) => { poolPromise = undefined; throw err; });
  }
  return poolPromise;
}

// params: { name: [sql.Type, value] }
function bind(request, params = {}) {
  for (const [name, [type, value]] of Object.entries(params)) request.input(name, type, value);
  return request;
}
async function query(text, params) {
  return (await bind((await getPool()).request(), params).query(text)).recordset || [];
}
async function one(text, params) { return (await query(text, params))[0] || null; }

// Runs fn(q) inside a transaction; q has the same shape as query().
async function tx(fn) {
  const t = new sql.Transaction(await getPool());
  await t.begin();
  try {
    const q = async (text, params) => (await bind(new sql.Request(t), params).query(text)).recordset || [];
    const out = await fn(q);
    await t.commit();
    return out;
  } catch (err) {
    try { await t.rollback(); } catch (_) { /* already rolled back */ }
    throw err;
  }
}

async function ensureSchema() {
  const text = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  for (const batch of text.split(/^\s*GO\s*$/m).map((s) => s.trim()).filter(Boolean)) {
    await (await getPool()).request().batch(batch);
  }
}

module.exports = { sql, query, one, tx, ensureSchema, getPool };
