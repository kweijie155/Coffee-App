import { saveFile, type SaveResult } from '../app/device';
import { backupFileName, makeBackup, markExported } from '../storage/backup';

// Export everything. It only counts as a backup if K didn't cancel.
export async function exportNow(): Promise<SaveResult> {
  const now = new Date();
  const backup = await makeBackup(now);
  const result = await saveFile(backupFileName(now), JSON.stringify(backup, null, 2));
  if (result === 'saved') await markExported(now.toISOString());
  return result;
}
