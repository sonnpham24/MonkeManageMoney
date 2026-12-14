import type { UpdaterState } from './types';

export interface ParsedGitHubRelease {
  version: string;
  releaseNotes: string | null;
  apkUrl: string | null;
}

export function normalizeSemver(raw: string): string {
  return raw.trim().replace(/^v/i, '').split(/[-+]/)[0] ?? '';
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeSemver(a)
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);
  const pb = normalizeSemver(b)
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function parseGitHubLatestRelease(payload: unknown): ParsedGitHubRelease {
  const obj = (payload && typeof payload === 'object' ? payload : {}) as {
    tag_name?: unknown;
    name?: unknown;
    body?: unknown;
    assets?: unknown;
  };
  const tagRaw = typeof obj.tag_name === 'string' ? obj.tag_name : typeof obj.name === 'string' ? obj.name : '';
  const version = normalizeSemver(tagRaw);
  const body = typeof obj.body === 'string' ? obj.body.trim() : '';
  const releaseNotes = body || null;

  let apkUrl: string | null = null;
  if (Array.isArray(obj.assets)) {
    const apkAssets = obj.assets.filter(
      (a): a is { name?: string; browser_download_url?: string } =>
        Boolean(a && typeof a === 'object' && typeof (a as { browser_download_url?: unknown }).browser_download_url === 'string'),
    );
    const exactMatch = apkAssets.find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase() === 'monkemanagemoney.apk',
    );
    const anyApk = apkAssets.find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk'),
    );
    apkUrl = (exactMatch ?? anyApk)?.browser_download_url ?? null;
  }

  return { version, releaseNotes, apkUrl };
}

export interface MobileUpdaterDeps {
  isNativeAndroid: boolean;
  currentVersion: string;
  fetchLatestRelease: () => Promise<ParsedGitHubRelease>;
  downloadApk: (url: string, onProgress: (percent: number) => void) => Promise<string>;
  installApk: (filePath?: string) => Promise<{ installed: boolean; permissionRequired: boolean }>;
  onStateChange?: (state: UpdaterState) => void;
}

export class MobileUpdaterController {
  private readonly isNativeAndroid: boolean;
  private readonly fetchLatestRelease: MobileUpdaterDeps['fetchLatestRelease'];
  private readonly downloadApk: MobileUpdaterDeps['downloadApk'];
  private readonly installApk: MobileUpdaterDeps['installApk'];
  private readonly listeners = new Set<(state: UpdaterState) => void>();

  private state: UpdaterState;
  private latestApkUrl: string | null = null;
  private downloadedFilePath: string | null = null;

  constructor(deps: MobileUpdaterDeps) {
    this.isNativeAndroid = deps.isNativeAndroid;
    this.fetchLatestRelease = deps.fetchLatestRelease;
    this.downloadApk = deps.downloadApk;
    this.installApk = deps.installApk;
    if (deps.onStateChange) this.listeners.add(deps.onStateChange);

    this.state = {
      status: deps.isNativeAndroid ? 'idle' : 'not-packaged',
      currentVersion: normalizeSemver(deps.currentVersion) || deps.currentVersion,
      availableVersion: null,
      releaseNotes: null,
      downloadPercent: 0,
      errorMessage: null,
    };
  }

  private setState(patch: Partial<UpdaterState>): UpdaterState {
    this.state = { ...this.state, ...patch };
    const snap = this.getState();
    this.listeners.forEach((cb) => cb(snap));
    return snap;
  }

  getState(): UpdaterState {
    return { ...this.state };
  }

  onStateChange(cb: (state: UpdaterState) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  async checkForUpdates(silent = false): Promise<UpdaterState> {
    if (!this.isNativeAndroid) {
      if (silent) return this.getState();
      return this.setState({ status: 'not-packaged', errorMessage: null });
    }
    if (this.state.status === 'checking' || this.state.status === 'downloading') {
      return this.getState();
    }
    if (this.state.status === 'downloaded' && this.downloadedFilePath) {
      return this.getState();
    }

    this.setState({ status: 'checking', errorMessage: null });
    try {
      const latest = await this.fetchLatestRelease();
      if (!latest.version || compareSemver(latest.version, this.state.currentVersion) <= 0) {
        this.latestApkUrl = null;
        return this.setState({
          status: silent ? 'idle' : 'not-available',
          availableVersion: null,
          releaseNotes: null,
          downloadPercent: 0,
          errorMessage: null,
        });
      }

      if (!latest.apkUrl) {
        if (silent) {
          return this.setState({ status: 'idle', errorMessage: null });
        }
        return this.setState({
          status: 'error',
          errorMessage: 'APK asset missing in latest release',
        });
      }

      this.latestApkUrl = latest.apkUrl;
      return this.setState({
        status: 'available',
        availableVersion: latest.version,
        releaseNotes: latest.releaseNotes,
        downloadPercent: 0,
        errorMessage: null,
      });
    } catch (err) {
      if (silent) {
        return this.setState({ status: 'idle', errorMessage: null });
      }
      const msg = err instanceof Error ? err.message : String(err ?? 'Check failed');
      return this.setState({ status: 'error', errorMessage: msg });
    }
  }

  async downloadUpdate(): Promise<void> {
    if (!this.isNativeAndroid) {
      this.setState({ status: 'not-packaged', errorMessage: null });
      return;
    }
    if (!this.latestApkUrl) {
      this.setState({ status: 'error', errorMessage: 'No APK download URL available' });
      return;
    }
    if (this.state.status === 'downloading') return;

    this.setState({ status: 'downloading', downloadPercent: 0, errorMessage: null });
    try {
      const filePath = await this.downloadApk(this.latestApkUrl, (percent) => {
        if (this.state.status === 'downloading') {
          this.setState({
            status: 'downloading',
            downloadPercent: Math.max(0, Math.min(100, Math.round(percent))),
          });
        }
      });
      this.downloadedFilePath = filePath;
      this.setState({
        status: 'downloaded',
        downloadPercent: 100,
        errorMessage: null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err ?? 'Download failed');
      this.setState({ status: 'error', errorMessage: msg });
    }
  }

  async installUpdate(): Promise<void> {
    if (!this.isNativeAndroid || this.state.status !== 'downloaded') return;
    try {
      const res = await this.installApk(this.downloadedFilePath ?? undefined);
      if (res.permissionRequired) {
        this.setState({
          status: 'downloaded',
          errorMessage: 'INSTALL_PERMISSION_REQUIRED',
        });
      } else {
        this.setState({
          status: 'downloaded',
          errorMessage: null,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err ?? 'Install failed');
      this.setState({ status: 'error', errorMessage: msg });
    }
  }
}

