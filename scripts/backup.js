require('dotenv').config();
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const BACKUP_DIR = process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups');
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
const RETENTION_DAYS = parseInt(process.env.BACKUP_RETENTION_DAYS) || 7;
const DATABASE_URL = process.env.DATABASE_URL;

function formatDate() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}_${pad(now.getUTCHours())}-${pad(now.getUTCMinutes())}`;
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function deleteOldBackups() {
  const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const entries = fs.readdirSync(BACKUP_DIR);
  let deleted = 0;
  for (const entry of entries) {
    const fullPath = path.join(BACKUP_DIR, entry);
    const stat = fs.statSync(fullPath);
    if (stat.mtimeMs < cutoff) {
      fs.rmSync(fullPath, { recursive: true, force: true });
      deleted++;
    }
  }
  if (deleted > 0) console.log(`[backup] ${deleted} backups antigos removidos.`);
}

async function main() {
  if (!DATABASE_URL) {
    console.error('[backup] DATABASE_URL não definida.');
    process.exit(1);
  }

  ensureDir(BACKUP_DIR);

  const timestamp = formatDate();
  const backupFolder = path.join(BACKUP_DIR, `backup_${timestamp}`);
  ensureDir(backupFolder);

  // --- PostgreSQL dump ---
  const dbFile = path.join(backupFolder, 'database.sql');
  console.log('[backup] Gerando dump do banco de dados...');
  try {
    execSync(`pg_dump "${DATABASE_URL}" -f "${dbFile}"`, { stdio: 'inherit' });
    console.log(`[backup] Banco salvo em: ${dbFile}`);
  } catch (err) {
    console.error('[backup] Falha no dump do banco:', err.message);
    process.exit(1);
  }

  // --- Uploads (fotos de perfil) ---
  if (fs.existsSync(UPLOADS_DIR)) {
    const uploadsBackup = path.join(backupFolder, 'uploads');
    ensureDir(uploadsBackup);
    console.log('[backup] Copiando uploads...');
    try {
      execSync(`cp -r "${UPLOADS_DIR}/." "${uploadsBackup}/"`, { stdio: 'inherit' });
      console.log(`[backup] Uploads salvos em: ${uploadsBackup}`);
    } catch (err) {
      console.error('[backup] Falha ao copiar uploads:', err.message);
    }
  } else {
    console.log('[backup] Diretório de uploads não encontrado, pulando.');
  }

  // --- Limpeza de backups antigos ---
  deleteOldBackups();

  console.log(`[backup] Concluído: ${backupFolder}`);
}

main();
