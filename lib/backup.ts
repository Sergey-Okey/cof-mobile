// Резервные копии (порт utils/backup.ts + server/api/backup/*): экспорт JSON,
// импорт файла, восстановление серверной копии, сброс. Профиль при сбросе остаётся.
import { Platform } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import * as DocumentPicker from 'expo-document-picker'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

import { apiRequest } from './api'
import type { Workspace } from './types'

import { parseBackupPayload, type BackupPayload } from './backupPayload'
export type { BackupPayload } from './backupPayload'

export function buildBackupPayload(workspace: Workspace): BackupPayload {
  return { version: 1, exportedAt: new Date().toISOString(), workspace }
}

export function backupFileName(date = new Date()): string {
  return `cof-backup-${date.toISOString().split('T')[0]}.json`
}

/** Экспорт: файл через системный «Поделиться», а без него — JSON в буфер обмена. */
export async function exportBackup(workspace: Workspace): Promise<'shared' | 'clipboard'> {
  const json = JSON.stringify(buildBackupPayload(workspace), null, 2)
  if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) {
    const file = new File(Paths.cache, backupFileName())
    if (file.exists) file.delete()
    file.create()
    file.write(json)
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Резервная копия COF',
    })
    return 'shared'
  }
  await Clipboard.setStringAsync(json)
  return 'clipboard'
}

export async function selectBackupPayload(): Promise<{workspace: Workspace; exportedAt?: string} | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain'], copyToCacheDirectory: true, multiple: false,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const raw = asset.file ? await asset.file.text() : await new File(asset.uri).text();
  return parseBackupPayload(raw);
}

/** Account import remains a real authenticated server restore. */
export async function importBackup(userId: string): Promise<boolean> {
  const payload = await selectBackupPayload();
  if (!payload) return false;
  await apiRequest('/api/backup/restore', {
    method: 'POST', body: JSON.stringify({ userId, exportedAt: payload.exportedAt, workspace: payload.workspace }),
  });
  return true;
}

/** Восстановление последней серверной копии (сервер пишет её при каждом sync). */
export async function restoreServerBackup(userId: string): Promise<void> {
  await apiRequest('/api/backup/restore', {
    method: 'POST',
    body: JSON.stringify({ userId }),
  })
}

/** Сброс данных: пустые задачи/доски/награды/теги, профиль и логин остаются. */
export async function resetWorkspace(userId: string, workspace: Workspace): Promise<void> {
  await apiRequest('/api/sync', {
    method: 'POST',
    body: JSON.stringify({
      userId,
      user: workspace.user,
      tasks: { tasks: [], completionLog: [], completedTasksHistory: [] },
      branches: { boards: [], branches: [], activeBoardId: null },
      rewards: { rewards: [] },
      tags: { tags: [] },
      ...(workspace.ui ? { ui: workspace.ui } : {}),
      ...(workspace.settings ? { settings: workspace.settings } : {}),
      intent: 'reset',
    }),
  })
}
