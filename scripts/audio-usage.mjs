import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

export function usage(file, category, amount, limit) {
  if (!amount && !existsSync(file)) return 0;
  if (amount) mkdirSync(path.dirname(file),{recursive:true});
  const db = new DatabaseSync(file,{readOnly:!amount});
  try {
    db.exec('PRAGMA busy_timeout=5000');
    if (amount) db.exec('BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS usage(month TEXT, category TEXT, chars INTEGER, PRIMARY KEY(month,category))');
    const month = new Date().toISOString().slice(0,7);
    const total = db.prepare('SELECT COALESCE(SUM(chars),0) AS n FROM usage WHERE month=?').get(month).n;
    if (amount) {
      if (total+amount>limit) throw new Error('Limite mensal local atingido.');
      db.prepare('INSERT INTO usage VALUES(?,?,?) ON CONFLICT(month,category) DO UPDATE SET chars=chars+excluded.chars').run(month,category,amount);
      db.exec('COMMIT');
    }
    return total+amount;
  } finally { db.close(); }
}
