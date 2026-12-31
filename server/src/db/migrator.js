const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { getPool, ensureDatabaseExists } = require('../config/db');

const MIGRATIONS_DIR = path.resolve(__dirname, 'migrations');

function computeMd5(content) {
  return crypto.createHash('md5').update(content.trim().replace(/\r\n/g, '\n')).digest('hex');
}

/**
 * Splits a SQL script into individual statements while respecting quoted strings and comments.
 */
function splitSqlStatements(sql) {
  const statements = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
      }
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }

    if (!inSingle && !inDouble && !inBacktick) {
      if (ch === '-' && next === '-' && (i + 2 >= sql.length || /\s/.test(sql[i + 2]))) {
        inLineComment = true;
        i += 1;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i += 1;
        continue;
      }
    }

    if (ch === "'" && !inDouble && !inBacktick && sql[i - 1] !== '\\') {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && !inBacktick && sql[i - 1] !== '\\') {
      inDouble = !inDouble;
    } else if (ch === '`' && !inSingle && !inDouble) {
      inBacktick = !inBacktick;
    }

    if (ch === ';' && !inSingle && !inDouble && !inBacktick) {
      const trimmed = current.trim();
      if (trimmed) {
        statements.push(trimmed);
      }
      current = '';
    } else {
      current += ch;
    }
  }

  const tail = current.trim();
  if (tail) {
    statements.push(tail);
  }
  return statements;
}

/**
 * Parses a Liquibase-formatted SQL file into discrete changesets.
 * Example header:
 *   -- liquibase formatted sql
 *   -- changeset posyard:001-create-users-table
 *   -- comment: Create tenant users table
 */
function parseLiquibaseSqlFile(filename, content) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const changesets = [];
  let current = null;

  for (const line of lines) {
    const csMatch = line.match(/^--\s*changeset\s+([^:\s]+):([^\s]+)(.*)$/i);
    if (csMatch) {
      if (current) {
        changesets.push(current);
      }
      current = {
        author: csMatch[1],
        id: csMatch[2],
        filename,
        comment: '',
        sqlLines: [],
      };
      continue;
    }

    if (current) {
      const commentMatch = line.match(/^--\s*comment:\s*(.*)$/i);
      if (commentMatch && !current.sqlLines.some((l) => l.trim() && !l.trim().startsWith('--'))) {
        current.comment = commentMatch[1].trim();
        continue;
      }
      if (/^--\s*rollback\b/i.test(line)) {
        continue;
      }
      current.sqlLines.push(line);
    }
  }

  if (current) {
    changesets.push(current);
  }

  // Fallback if file has no changeset headers: treat entire file as one changeset
  if (changesets.length === 0 && content.trim()) {
    changesets.push({
      author: 'system',
      id: path.basename(filename, '.sql'),
      filename,
      comment: `Auto-loaded ${filename}`,
      sqlLines: lines,
    });
  }

  return changesets.map((cs) => {
    const sql = cs.sqlLines.join('\n').trim();
    return {
      author: cs.author,
      id: cs.id,
      filename: cs.filename,
      comment: cs.comment,
      sql,
      md5sum: computeMd5(sql),
      statements: splitSqlStatements(sql),
    };
  });
}

async function ensureChangelogTables(conn) {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS databasechangelog (
      id VARCHAR(255) NOT NULL,
      author VARCHAR(255) NOT NULL,
      filename VARCHAR(255) NOT NULL,
      dateexecuted DATETIME NOT NULL,
      orderexecuted INT NOT NULL,
      exectype VARCHAR(20) NOT NULL,
      md5sum VARCHAR(64) NOT NULL,
      description VARCHAR(255) NULL,
      comments VARCHAR(500) NULL,
      PRIMARY KEY (id, author, filename)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await conn.query(`
    CREATE TABLE IF NOT EXISTS databasechangeloglock (
      id INT NOT NULL PRIMARY KEY,
      locked TINYINT(1) NOT NULL DEFAULT 0,
      lockgranted DATETIME NULL,
      lockedby VARCHAR(255) NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await conn.query(
    `INSERT IGNORE INTO databasechangeloglock (id, locked, lockgranted, lockedby) VALUES (1, 0, NULL, NULL)`
  );
}

async function acquireLock(conn) {
  const lockedBy = `${os.hostname()}-${process.pid}`;
  const [result] = await conn.query(
    `UPDATE databasechangeloglock
     SET locked = 1, lockgranted = NOW(), lockedby = ?
     WHERE id = 1 AND locked = 0`,
    [lockedBy]
  );

  if (result.affectedRows === 0) {
    const [rows] = await conn.query(`SELECT lockedby, lockgranted FROM databasechangeloglock WHERE id = 1`);
    const info = rows[0] || {};
    throw new Error(
      `Migration lock is currently held by ${info.lockedby || 'unknown'} since ${info.lockgranted || 'unknown'}.`
    );
  }
}

async function releaseLock(conn) {
  await conn.query(
    `UPDATE databasechangeloglock SET locked = 0, lockgranted = NULL, lockedby = NULL WHERE id = 1`
  );
}

/**
 * Liquibase-style auto migration runner.
 * Creates DB if missing, locks changelog, checks MD5 checksums, and executes pending SQL changesets.
 */
async function runMigrations({ logger = console } = {}) {
  await ensureDatabaseExists();
  const pool = getPool();
  const conn = await pool.getConnection();
  let lockAcquired = false;

  try {
    await ensureChangelogTables(conn);
    await acquireLock(conn);
    lockAcquired = true;

    const [executedRows] = await conn.query(
      `SELECT id, author, filename, md5sum, orderexecuted FROM databasechangelog ORDER BY orderexecuted ASC`
    );
    const executedMap = new Map();
    let maxOrder = 0;
    for (const row of executedRows) {
      executedMap.set(`${row.author}:${row.id}:${row.filename}`, row);
      if (row.orderexecuted > maxOrder) maxOrder = row.orderexecuted;
    }

    if (!fs.existsSync(MIGRATIONS_DIR)) {
      logger.log('[migrations] No migrations directory found.');
      return { applied: 0, skipped: 0 };
    }

    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort((a, b) => a.localeCompare(b));

    let applied = 0;
    let skipped = 0;

    for (const file of files) {
      const fullPath = path.join(MIGRATIONS_DIR, file);
      const content = fs.readFileSync(fullPath, 'utf8');
      const changesets = parseLiquibaseSqlFile(file, content);

      for (const cs of changesets) {
        const key = `${cs.author}:${cs.id}:${cs.filename}`;
        const existing = executedMap.get(key);

        if (existing) {
          if (existing.md5sum !== cs.md5sum) {
            throw new Error(
              `[migrations] Checksum mismatch for changeset ${key}. Expected ${existing.md5sum}, got ${cs.md5sum}. Never edit applied migrations; add a new SQL file instead.`
            );
          }
          skipped += 1;
          continue;
        }

        if (cs.statements.length === 0) {
          continue;
        }

        logger.log(`[migrations] Applying ${cs.filename} :: ${cs.author}:${cs.id}${cs.comment ? ` - ${cs.comment}` : ''}`);
        for (const stmt of cs.statements) {
          await conn.query(stmt);
        }

        maxOrder += 1;
        await conn.query(
          `INSERT INTO databasechangelog
           (id, author, filename, dateexecuted, orderexecuted, exectype, md5sum, description, comments)
           VALUES (?, ?, ?, NOW(), ?, 'EXECUTED', ?, ?, ?)`,
          [
            cs.id,
            cs.author,
            cs.filename,
            maxOrder,
            cs.md5sum,
            `sql (${cs.statements.length} statement${cs.statements.length === 1 ? '' : 's'})`,
            cs.comment || null,
          ]
        );
        applied += 1;
      }
    }

    logger.log(`[migrations] Complete. Applied: ${applied}, Already up to date: ${skipped}.`);
    return { applied, skipped };
  } finally {
    if (lockAcquired) {
      try {
        await releaseLock(conn);
      } catch (releaseErr) {
        logger.error('[migrations] Failed to release migration lock:', releaseErr.message);
      }
    }
    conn.release();
  }
}

module.exports = {
  runMigrations,
  parseLiquibaseSqlFile,
  splitSqlStatements,
};
