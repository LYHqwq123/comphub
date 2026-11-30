import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import type { CompetitionItem, ReminderConfig } from '../types/contract';
import { addDaysIso, parseIsoParts } from '../utils/dates';
import { isNativeApp } from './nativeBridge';

export const DEFAULT_REMINDER_CONFIG: ReminderConfig = {
  enabled: true,
  leadDays: [7, 3, 1],
  notifyHour: 9,
};

function stableIntId(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 2_000_000_000 + 1;
}

function buildLocalDate(isoDate: string, hour: number): Date | null {
  const parts = parseIsoParts(isoDate);
  if (!parts) return null;
  return new Date(parts.y, parts.m - 1, parts.d, hour, 0, 0, 0);
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return true;
    const req = await LocalNotifications.requestPermissions();
    return req.display === 'granted';
  } catch {
    return false;
  }
}

export async function sendTestNotification(): Promise<{ ok: boolean; message: string }> {
  if (!isNativeApp()) {
    return { ok: false, message: '本地系统通知仅在 Android App 安装后生效' };
  }
  const granted = await ensureNotificationPermission();
  if (!granted) {
    return { ok: false, message: '未获得系统通知权限，请在系统设置中开启通知' };
  }
  await LocalNotifications.schedule({
    notifications: [
      {
        id: stableIntId(`test-${Date.now()}`),
        title: 'CompHub 提醒测试正常',
        body: '收藏赛事后，将在报名截止前自动提醒防漏赛。',
        schedule: { at: new Date(Date.now() + 1500), allowWhileIdle: true },
      },
    ],
  });
  return { ok: true, message: '已发送测试通知，请留意系统状态栏' };
}

export async function syncCompetitionReminders(
  trackedItems: CompetitionItem[],
  config: ReminderConfig,
): Promise<{ scheduledCount: number; permitted: boolean }> {
  if (!isNativeApp()) {
    return { scheduledCount: 0, permitted: false };
  }
  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }
  } catch {
    // Continue scheduling even if clearing pending failed
  }

  if (!config.enabled || trackedItems.length === 0) {
    return { scheduledCount: 0, permitted: true };
  }

  const perm = await LocalNotifications.checkPermissions();
  if (perm.display !== 'granted') {
    return { scheduledCount: 0, permitted: false };
  }

  const nowMs = Date.now();
  const candidates: { at: Date; item: LocalNotificationSchema }[] = [];
  const leadDays = Array.from(new Set(config.leadDays)).filter((d) => d >= 0 && d <= 30);

  for (const comp of trackedItems) {
    const targetIso = comp.registrationDeadline ?? comp.startDate;
    if (!targetIso) continue;
    const kindLabel = comp.registrationDeadline ? '报名截止' : '开赛';

    for (const lead of leadDays) {
      const fireIso = addDaysIso(targetIso, -lead);
      if (!fireIso) continue;
      const fireDate = buildLocalDate(fireIso, config.notifyHour);
      if (!fireDate || fireDate.getTime() <= nowMs + 60_000) continue;

      const leadText = lead === 0 ? '今天' : `${lead} 天后`;
      candidates.push({
        at: fireDate,
        item: {
          id: stableIntId(`${comp.id}:${targetIso}:${lead}`),
          title: `${leadText}${kindLabel}：${comp.title}`,
          body: `${comp.sourceName} · ${kindLabel}日期 ${targetIso}`,
          schedule: { at: fireDate, allowWhileIdle: true },
        },
      });
    }
  }

  candidates.sort((a, b) => a.at.getTime() - b.at.getTime());
  const selected = candidates.slice(0, 60).map((c) => c.item);
  if (selected.length > 0) {
    await LocalNotifications.schedule({ notifications: selected });
  }
  return { scheduledCount: selected.length, permitted: true };
}
