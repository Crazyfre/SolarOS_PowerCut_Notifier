import axios from 'axios';
import packageJson from '../../package.json';

const CURRENT_VERSION = packageJson.version;
const GITHUB_RELEASE_API = 'https://api.github.com/repos/Crazyfre/SolarOS_PowerCut_Notifier/releases/latest';
const TRUSTED_RELEASE_PREFIX = 'https://github.com/Crazyfre/SolarOS_PowerCut_Notifier/releases';
const TRUSTED_DOWNLOAD_PREFIX = `${TRUSTED_RELEASE_PREFIX}/download/`;
const CANONICAL_RELEASE_URL = 'https://github.com/Crazyfre/SolarOS_PowerCut_Notifier/releases/latest';

function sanitizeReleaseUrl(url: unknown): string {
  if (typeof url === 'string' && url.startsWith(`${TRUSTED_RELEASE_PREFIX}/`)) {
    return url;
  }
  return CANONICAL_RELEASE_URL;
}

export function sanitizeApkUrl(url: unknown): string | null {
  if (typeof url === 'string' && url.startsWith(TRUSTED_DOWNLOAD_PREFIX) && url.toLowerCase().endsWith('.apk')) {
    return url;
  }
  return null;
}

interface GithubReleaseAsset {
  name?: unknown;
  browser_download_url?: unknown;
  content_type?: unknown;
  digest?: unknown;
  size?: unknown;
}

export interface ApkAssetInfo {
  apkUrl: string;
  apkSha256: string | null;
  apkSizeBytes: number | null;
}

/** Pick the release APK asset from a GitHub release payload, preferring non-debug builds. */
export function selectApkAsset(assets: unknown): ApkAssetInfo | null {
  if (!Array.isArray(assets)) return null;
  const candidates = assets
    .map((raw) => {
      const asset = raw as GithubReleaseAsset;
      const name = typeof asset?.name === 'string' ? asset.name : '';
      const apkUrl = sanitizeApkUrl(asset?.browser_download_url);
      if (!apkUrl) return null;
      const isApk =
        name.toLowerCase().endsWith('.apk') ||
        asset?.content_type === 'application/vnd.android.package-archive';
      if (!isApk) return null;
      const shaMatch = typeof asset?.digest === 'string'
        ? /^sha256:([0-9a-f]{64})$/i.exec(asset.digest.trim())
        : null;
      const size = typeof asset?.size === 'number' && Number.isFinite(asset.size) && asset.size > 0
        ? asset.size
        : null;
      const isDebug = name.toLowerCase().includes('debug');
      return { isDebug, name, apkUrl, apkSha256: shaMatch ? shaMatch[1].toLowerCase() : null, apkSizeBytes: size };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => Number(a.isDebug) - Number(b.isDebug));

  if (candidates.length === 0) return null;
  const { apkUrl, apkSha256, apkSizeBytes } = candidates[0];
  return { apkUrl, apkSha256, apkSizeBytes };
}

/** Semver precedence, including prereleases and the workflow's release-v tags. */
export function compareVersions(left: string, right: string): number {
  const parse = (version: string) => /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(version.replace(/^(?:release-)?v/, ''));
  const a = parse(left), b = parse(right);
  if (!a || !b) return 0;
  for (let i = 1; i <= 3; i++) {
    const delta = Number(a[i]) - Number(b[i]);
    if (delta) return Math.sign(delta);
  }
  if (a[4] === b[4]) return 0;
  if (!a[4]) return 1;
  if (!b[4]) return -1;
  const preA = a[4].split('.'), preB = b[4].split('.');
  for (let i = 0; i < Math.max(preA.length, preB.length); i++) {
    if (preA[i] === undefined) return -1;
    if (preB[i] === undefined) return 1;
    if (preA[i] === preB[i]) continue;
    const numA = /^\d+$/.test(preA[i]), numB = /^\d+$/.test(preB[i]);
    if (numA && numB) return Math.sign(Number(preA[i]) - Number(preB[i]));
    if (numA !== numB) return numA ? -1 : 1;
    return preA[i] < preB[i] ? -1 : 1;
  }
  return 0;
}

export interface UpdateInfo {
  updateAvailable: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  apkUrl?: string | null;
  apkSha256?: string | null;
  apkSizeBytes?: number | null;
}

export async function checkForUpdates(): Promise<UpdateInfo> {
  try {
    const response = await axios.get(GITHUB_RELEASE_API, {
      headers: {
        'User-Agent': 'SolarGuard-App',
      },
      timeout: 5000,
    });

    const latestTag = response.data.tag_name; // e.g. "v1.1.0" or "1.1.0"
    if (typeof latestTag !== 'string' || !latestTag) {
      return {
        updateAvailable: false,
        currentVersion: CURRENT_VERSION,
        latestVersion: CURRENT_VERSION,
        releaseUrl: CANONICAL_RELEASE_URL,
      };
    }

    const latestVersion = latestTag.replace(/^(?:release-)?v/, '');
    const releaseUrl = sanitizeReleaseUrl(response.data.html_url);
    const asset = selectApkAsset(response.data.assets);

    const updateAvailable = compareVersions(latestVersion, CURRENT_VERSION) > 0;

    return {
      updateAvailable,
      currentVersion: CURRENT_VERSION,
      latestVersion,
      releaseUrl,
      apkUrl: asset?.apkUrl ?? null,
      apkSha256: asset?.apkSha256 ?? null,
      apkSizeBytes: asset?.apkSizeBytes ?? null,
    };
  } catch (error) {
    console.error('[UpdateChecker] Failed to check for updates:', error);
    return {
      updateAvailable: false,
      currentVersion: CURRENT_VERSION,
      latestVersion: CURRENT_VERSION,
      releaseUrl: '',
    };
  }
}
