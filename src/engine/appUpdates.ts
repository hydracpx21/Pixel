import { installNativeUpdate } from "./nativeUpdate";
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

const GITHUB_RELEASE_API = "https://api.github.com/repos/hydracpx21/Pixel/releases/latest";

function normalizeUpdate(data: Partial<AppUpdate>): AppUpdate | null {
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
}

export async function fetchLatestUpdate(): Promise<AppUpdate | null> {
  let best: AppUpdate | null = null;
  const consider = (update: AppUpdate | null) => {
    if (update && (!best || compareVersions(update.version, best.version) > 0)) best = update;
  };

  for (const url of ["/api/updates/latest", "/updates.json"]) {
    try {
      const response = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) continue;
      consider(normalizeUpdate((await response.json()) as Partial<AppUpdate>));
    } catch {
      // Try the next feed.
    }
  }

  try {
    const response = await fetch(GITHUB_RELEASE_API, {
      cache: "no-store",
      headers: { Accept: "application/vnd.github+json" },
    });
    if (response.ok) {
      const release = (await response.json()) as {
        tag_name?: string;
        body?: string;
        published_at?: string;
        assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
      };
      const asset = release.assets?.find((item) => item.name?.endsWith(".apk"));
      if (asset?.browser_download_url) {
        consider(normalizeUpdate({
          version: release.tag_name?.replace(/^v/i, ""),
          notes: release.body ?? "",
          publishedAt: release.published_at ?? null,
          apkUrl: asset.browser_download_url,
          apkSize: asset.size,
        }));
      }
    }
  } catch {
    // GitHub may be unavailable or rate-limited.
  }

  return best;
}

export async function applyAppUpdate(update: AppUpdate): Promise<void> {
  if (update.apkUrl && isAndroidApp()) {
    try {
      if (await installNativeUpdate(update.apkUrl)) return;
    } catch {
      // Fall back to the browser download.
    }
    window.location.assign(update.apkUrl);
    return;
  }
  void navigator.serviceWorker?.getRegistration().then((registration) => registration?.update()).catch(() => undefined);
  window.location.reload();
}
