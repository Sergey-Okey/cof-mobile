import type { Workspace } from './types'

export type BackupPayload = {
  version: 1
  exportedAt: string
  workspace: Workspace
}

/** Parse a selected backup, without sending it anywhere. Dev reuses this local reader. */
export function parseBackupPayload(raw: string): {workspace: Workspace; exportedAt?: string} {
  const parsed = JSON.parse(raw) as Partial<BackupPayload> & Partial<Workspace>;
  const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
  if (!record(parsed)) throw new Error('В файле нет данных COF');
  const workspace = record(parsed.workspace) ? parsed.workspace : parsed.tasks || parsed.branches || parsed.user ? parsed as Workspace : null;
  if (!workspace) throw new Error('В файле нет данных COF');
  for (const [slice, list] of [[workspace.tasks,'tasks'],[workspace.branches,'boards'],[workspace.branches,'branches'],[workspace.tags,'tags'],[workspace.rewards,'rewards'],[workspace.calendarEvents,'events']] as const) {
    if (slice !== undefined && !record(slice)) throw new Error('Некорректная структура резервной копии');
    const rows = record(slice) ? (slice as Record<string, unknown>)[list] : undefined;
    if (rows !== undefined && (!Array.isArray(rows) || !rows.every(record))) throw new Error('Некорректные данные в резервной копии');
  }
  if (workspace.user !== undefined && !record(workspace.user)) throw new Error('Некорректный профиль в резервной копии');
  return { workspace, exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined };
}
