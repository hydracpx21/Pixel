import { APP_VERSION } from "../version";

export { APP_VERSION };

export interface AppUpdate {
  version: string;
  notes: string;
  publishedAt: string | null;
  apkUrl: string | null;
  apkSize?: number;
  sha256?: string;
  force?: boolean;
}

export const isAndroidApp = (): boolean => /Android/i.test(navigator.userAgent);

export function compareVersions(a: string, b: string): number {
  const left = a.split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0);
  const right = b.split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export async function fetchLatestUpdate(): Promise<AppUpdate | null> {
  for (const url of ["/api/updates/latest", "/updates.json"]) {
    try {
      const response = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) continue;
      const data = (await response.json()) as Partial<AppUpdate>;
      if (!data.version || compareVersions(data.version, APP_VERSION) <= 0) return null;
      return {
        version: data.version,
        notes: data.notes ?? "",
        publishedAt: data.publishedAt ?? null,
        apkUrl: data.apkUrl ?? null,
        apkSize: data.apkSize,
        sha256: data.sha256,
        force: Boolean(data.force),
      };
    } catch {
      // Try the next feed.
    }
  }
  return null;
}

export function applyAppUpdate(update: AppUpdate): void {
  if (update.apkUrl && isAndroidApp()) {
    window.location.assign(update.apkUrl);
    return;
  }
  void navigator.serviceWorker?.getRegistration().then((registration) => registration?.update()).catch(() => undefined);
  window.location.reload();
}
