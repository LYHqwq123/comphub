import type { UpdateCheckResult } from '../types/contract';
import { sanitizeHttpUrl } from '../utils/filters';
import { nativeGetText } from './nativeBridge';

const RELEASES_API = 'https://api.github.com/repos/LYHqwq123/comphub/releases/latest';
const RELEASES_PAGE = 'https://github.com/LYHqwq123/comphub/releases';

export function getAppVersion(): string {
  return typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
}

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function selectReleaseApkAsset<T extends { name?: string; browser_download_url?: string }>(
  assets: T[] | undefined,
): T | undefined {
  const candidates = (assets ?? []).filter((asset) => {
    const lower = (asset.name ?? '').trim().toLowerCase();
    return lower.endsWith('.apk') && !lower.endsWith('-debug.apk') && lower !== 'app-debug.apk';
  });
  return (
    candidates.find((asset) => (asset.name ?? '').trim().toLowerCase().endsWith('-release.apk')) ??
    candidates[0]
  );
}

export async function checkAppUpdate(): Promise<UpdateCheckResult> {
  const currentVersion = getAppVersion();
  const res = await nativeGetText(RELEASES_API, {
    timeoutMs: 12_000,
    headers: { Accept: 'application/vnd.github+json' },
  });

  if (res.status === 404) {
    return {
      hasUpdate: false,
      currentVersion,
      latestVersion: currentVersion,
      releaseName: '暂无正式发布版本',
      notes: '仓库尚未发布 Release APK，可通过 GitHub Actions 手动构建获取安装包。',
      apkDownloadUrl: null,
      releasePageUrl: RELEASES_PAGE,
      publishedAt: null,
    };
  }

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`检查更新失败（HTTP ${res.status}）`);
  }

  const data = JSON.parse(res.text) as {
    tag_name?: string;
    name?: string;
    body?: string;
    html_url?: string;
    published_at?: string;
    assets?: { name?: string; browser_download_url?: string }[];
  };

  const latestVersion = (data.tag_name || currentVersion).replace(/^v/i, '');
  const apkAsset = selectReleaseApkAsset(data.assets);
  const apkDownloadUrl = sanitizeHttpUrl(apkAsset?.browser_download_url);
  const releasePageUrl = sanitizeHttpUrl(data.html_url) ?? RELEASES_PAGE;

  return {
    hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
    currentVersion,
    latestVersion,
    releaseName: data.name || data.tag_name || latestVersion,
    notes: (data.body || '').trim(),
    apkDownloadUrl,
    releasePageUrl,
    publishedAt: data.published_at ?? null,
  };
}
