import { api } from './api';
import type { BackupStatusInfo, DbBackup } from '../types/backup';
import type { Paginated } from '../types/product';

export const backupService = {
  async list(params: { page?: number; limit?: number } = {}) {
    const { data } = await api.get<Paginated<DbBackup>>('/backups', { params });
    return data;
  },
  async status() {
    const { data } = await api.get<BackupStatusInfo>('/backups/status');
    return data;
  },
  /** Manual run — the backend stamps the signed-in user's name on the file. */
  async run() {
    const { data } = await api.post<DbBackup>('/backups/run');
    return data;
  },
  /** Zip every uploaded/generated document and log the archive. */
  async runFiles() {
    const { data } = await api.post<DbBackup>('/backups/run-files');
    return data;
  },
  async upload(id: string) {
    const { data } = await api.post<DbBackup>(`/backups/${id}/upload`);
    return data;
  },
  async purge() {
    const { data } = await api.post<{ removed: string[] }>('/backups/purge');
    return data;
  },
};
