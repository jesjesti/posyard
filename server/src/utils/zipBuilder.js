const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Precomputed CRC32 table
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  return { dosDate, dosTime };
}

/**
 * Create a standard ZIP Buffer from an array of { name, content, mode? } entries.
 * Zero external dependencies — works identically on macOS, Linux, and Windows.
 */
function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const { dosDate, dosTime } = toDosDateTime();

  for (const entry of entries) {
    const fileName = entry.name.replace(/\\/g, '/');
    const nameBuf = Buffer.from(fileName, 'utf8');
    const rawBuf = Buffer.isBuffer(entry.content) ? entry.content : Buffer.from(entry.content);
    const compressedBuf = zlib.deflateRawSync(rawBuf);
    const crc = crc32(rawBuf);
    const unixMode = entry.mode || 0o100644;

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(8, 8); // method: deflate
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressedBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, compressedBuf);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE((3 << 8) | 20, 4); // version made by: Unix
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(8, 10); // method: deflate
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressedBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk number
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE((unixMode << 16) >>> 0, 38); // external attrs (preserves +x on .sh)
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + compressedBuf.length;
  }

  const centralSize = centralParts.reduce((sum, buf) => sum + buf.length, 0);

  // End of central directory record (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // central dir disk
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // comment len

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function collectDirectoryEntries(dirPath, rootPrefix, excludedNames, excludedExts, baseDir = dirPath) {
  const entries = [];
  const items = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const item of items) {
    if (excludedNames.has(item.name)) continue;
    const fullPath = path.join(dirPath, item.name);
    if (item.isDirectory()) {
      entries.push(...collectDirectoryEntries(fullPath, rootPrefix, excludedNames, excludedExts, baseDir));
    } else if (item.isFile()) {
      const ext = path.extname(item.name).toLowerCase();
      if (excludedExts.has(ext)) continue;
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      const isShell = ext === '.sh';
      entries.push({
        name: rootPrefix ? `${rootPrefix}/${relPath}` : relPath,
        content: fs.readFileSync(fullPath),
        mode: isShell ? 0o100755 : 0o100644,
      });
    }
  }
  return entries;
}

function buildDirectoryZipBuffer(dirPath, options = {}) {
  const {
    rootPrefix = 'posyard-print-agent',
    excludedNames = new Set(['__pycache__', 'app_env', 'venv', '.venv', '.DS_Store', 'print_bkup.py', '.gitignore']),
    excludedExts = new Set(['.pyc', '.pyo', '.log']),
  } = options;

  const entries = collectDirectoryEntries(dirPath, rootPrefix, excludedNames, excludedExts);
  return buildZipBuffer(entries);
}

module.exports = {
  buildZipBuffer,
  buildDirectoryZipBuffer,
};
