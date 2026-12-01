/**
 * Restores a DragStore backup into the MongoDB database configured in .env.
 *   npm run restore -- data/backups/dragstore-20261130-140000.json.gz --yes
 * Every collection is REPLACED by the backup content and all sessions are closed.
 */
import { loadConfig } from "../config.ts";
import { openDatabase } from "../db/database.ts";
import { restoreBackup } from "../services/backup.ts";

const [file, confirm] = process.argv.slice(2);
if (!file || confirm !== "--yes") {
  console.error("Usage: npm run restore -- <backup.json.gz> --yes   (replaces ALL current data)");
  process.exit(1);
}

const config = loadConfig();
const db = await openDatabase(config.mongoUri, config.mongoDb);
try {
  const counts = await restoreBackup(db, file);
  console.log(`[restore] ${file} -> ${config.mongoDb}`);
  for (const [name, n] of Object.entries(counts)) console.log(`  ${name}: ${n}`);
} finally {
  await db.close();
}
