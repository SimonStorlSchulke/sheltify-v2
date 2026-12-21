// Prints the text of .docx files: one line per paragraph, table cells separated by " | ".
// Usage: node docx-to-text.mjs [<file.docx> ...]
// Without arguments: all .docx files directly in MINDESTINFOS_DIR (from .env next to this script).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

function mindestinfosDir() {
  const envFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '.env');
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const dir = process.env.MINDESTINFOS_DIR;
  if (!dir) throw new Error(`MINDESTINFOS_DIR is not set (see ${envFile}.example)`);
  return dir;
}

function defaultFiles() {
  const dir = mindestinfosDir();
  console.log(`Ordner: ${dir}\n`);
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isFile() && e.name.toLowerCase().endsWith('.docx') && !e.name.startsWith('~$'))
    .map(e => path.join(dir, e.name));
}

function readZipEntry(buffer, wantedName) {
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('not a zip file');
  const entries = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  for (let i = 0; i < entries; i++) {
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localHeader = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);
    if (name === wantedName) {
      const dataStart = localHeader + 30 + buffer.readUInt16LE(localHeader + 26) + buffer.readUInt16LE(localHeader + 28);
      const data = buffer.subarray(dataStart, dataStart + compressedSize);
      return method === 0 ? data : zlib.inflateRawSync(data);
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error(`${wantedName} not found`);
}

function documentText(xml) {
  return xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br\/>/g, '\n')
    .replace(/<\/w:tc>/g, ' | ')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:sym [^>]*w:char="([0-9A-Fa-f]+)"[^>]*\/>/g, '[Symbol $1]')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n');
}

const args = process.argv.slice(2);
const files = args.length ? args : defaultFiles();
if (!files.length) console.log('Keine .docx-Dateien gefunden.');
for (const file of files) {
  const xml = readZipEntry(fs.readFileSync(file), 'word/document.xml').toString('utf8');
  console.log(`===== ${path.basename(file)}`);
  console.log(documentText(xml));
}
