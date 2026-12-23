import { saveFile, type SaveResult } from '../app/device';
import { backupFileName, makeBackup, markExported } from '../storage/backup';

// Export everything. It only counts as a backup if K didn't cancel. The phone can
// refuse to read its own storage, and then there is no file to save.
export async function exportNow(): Promise<SaveResult | 'failed'> {
  try {
    const now = new Date();
    const backup = await makeBackup(now);
    const result = await saveFile(backupFileName(now), JSON.stringify(backup, null, 2));
    if (result === 'saved') await markExported(now.toISOString());
    return result;
  } catch (e) {
    console.error(e);
    return 'failed';
  }
}
export const EXPORT_FAILED = 'The backup could not be made. Close the app, open it again and try once more.';
