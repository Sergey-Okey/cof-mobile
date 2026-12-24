export async function requestDeviceReminderPermission(): Promise<'allowed' | 'denied' | 'settings' | 'unsupported'> {
  return 'unsupported'
}
export async function getDeviceReminderPermission(): Promise<boolean> { return false }
export async function syncDeviceReminders(owner: string | null): Promise<void> { void owner }

export async function schedulePreviewDeviceReminder(delayMs: number): Promise<{ status: 'allowed' | 'denied' | 'settings' | 'unsupported'; identifier?: string }> { void delayMs; return { status: 'unsupported' } }
export async function cancelPreviewDeviceReminder(identifier: string): Promise<void> { void identifier }
