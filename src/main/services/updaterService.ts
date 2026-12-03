import type { UpdaterState } from '../../shared/types';

export type UpdaterEventName =
  | 'checking-for-update'
  | 'update-available'
  | 'update-not-available'
  | 'download-progress'
  | 'update-downloaded'
  | 'error';

export interface AutoUpdaterLike {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  on: (event: UpdaterEventName, listener: (...args: any[]) => void) => unknown;
  checkForUpdates: () => Promise<unknown>;
  downloadUpdate: () => Promise<unknown>;
  quitAndInstall: (isSilent?: boolean, isForceRunAfter?: boolean) => void;
}

export interface UpdaterServiceDeps {
  autoUpdater: AutoUpdaterLike;
  isPackaged: boolean;
  currentVersion: string;
  onBeforeInstall?: () => void;
  onStateChange?: (state: UpdaterState) => void;
}

function normalizeReleaseNotes(raw: unknown): string | null {
  if (typeof raw === 'string') {
    const clean = raw.replace(/<[^>]+>/g, '').trim();
    return clean || null;
  }
  if (Array.isArray(raw)) {
    const joined = raw
      .map((item) => {
        if (item && typeof item === 'object' && 'note' in item) {
          return String((item as { note: unknown }).note ?? '');
        }
        return '';
      })
      .filter(Boolean)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    return joined || null;
  }
  return null;
}

export class UpdaterService {
  private readonly autoUpdater: AutoUpdaterLike;
  private readonly isPackaged: boolean;
  private readonly onBeforeInstall?: () => void;
  private readonly onStateChange?: (state: UpdaterState) => void;
  private silentCheck = false;
  private state: UpdaterState;

  constructor(deps: UpdaterServiceDeps) {
    this.autoUpdater = deps.autoUpdater;
    this.isPackaged = deps.isPackaged;
    this.onBeforeInstall = deps.onBeforeInstall;
    this.onStateChange = deps.onStateChange;

    this.state = {
      status: 'idle',
      currentVersion: deps.currentVersion,
      availableVersion: null,
      releaseNotes: null,
      downloadPercent: 0,
      errorMessage: null,
    };

    this.autoUpdater.autoDownload = false;
    this.autoUpdater.autoInstallOnAppQuit = false;
    this.bindEvents();
  }

  private setState(patch: Partial<UpdaterState>): UpdaterState {
    this.state = { ...this.state, ...patch };
    this.onStateChange?.(this.state);
    return this.state;
  }

  private bindEvents(): void {
    this.autoUpdater.on('checking-for-update', () => {
      this.setState({ status: 'checking', errorMessage: null });
    });

    this.autoUpdater.on('update-available', (info: unknown) => {
      const obj = (info && typeof info === 'object' ? info : {}) as {
        version?: string;
        releaseNotes?: unknown;
      };
      this.silentCheck = false;
      this.setState({
        status: 'available',
        availableVersion: obj.version ?? null,
        releaseNotes: normalizeReleaseNotes(obj.releaseNotes),
        downloadPercent: 0,
        errorMessage: null,
      });
    });

    this.autoUpdater.on('update-not-available', () => {
      const wasSilent = this.silentCheck;
      this.silentCheck = false;
      this.setState({
        status: wasSilent ? 'idle' : 'not-available',
        availableVersion: null,
        releaseNotes: null,
        downloadPercent: 0,
        errorMessage: null,
      });
    });

    this.autoUpdater.on('download-progress', (progress: unknown) => {
      const obj = (progress && typeof progress === 'object' ? progress : {}) as {
        percent?: number;
      };
      const pct = Math.max(0, Math.min(100, Math.round(Number(obj.percent ?? 0))));
      this.setState({
        status: 'downloading',
        downloadPercent: pct,
        errorMessage: null,
      });
    });

    this.autoUpdater.on('update-downloaded', (info: unknown) => {
      const obj = (info && typeof info === 'object' ? info : {}) as {
        version?: string;
      };
      this.setState({
        status: 'downloaded',
        availableVersion: obj.version ?? this.state.availableVersion,
        downloadPercent: 100,
        errorMessage: null,
      });
    });

    this.autoUpdater.on('error', (err: unknown) => {
      const wasSilent = this.silentCheck;
      this.silentCheck = false;
      if (wasSilent) {
        this.setState({ status: 'idle', errorMessage: null });
        return;
      }
      const msg = err instanceof Error ? err.message : String(err ?? 'Unknown updater error');
      this.setState({ status: 'error', errorMessage: msg });
    });
  }

  getState(): UpdaterState {
    return { ...this.state };
  }

  async checkForUpdates(silent = false): Promise<UpdaterState> {
    if (!this.isPackaged) {
      if (silent) return this.getState();
      return this.setState({ status: 'not-packaged', errorMessage: null });
    }

    if (this.state.status === 'checking' || this.state.status === 'downloading') {
      return this.getState();
    }

    this.silentCheck = silent;
    this.setState({ status: 'checking', errorMessage: null });

    try {
      await this.autoUpdater.checkForUpdates();
    } catch (err) {
      if (silent) {
        this.silentCheck = false;
        return this.setState({ status: 'idle', errorMessage: null });
      }
      this.silentCheck = false;
      const msg = err instanceof Error ? err.message : String(err ?? 'Check failed');
      return this.setState({ status: 'error', errorMessage: msg });
    }

    return this.getState();
  }

  async downloadUpdate(): Promise<void> {
    if (!this.isPackaged) {
      this.setState({ status: 'not-packaged', errorMessage: null });
      return;
    }
    if (this.state.status !== 'available' && this.state.status !== 'error') {
      return;
    }
    this.setState({ status: 'downloading', downloadPercent: 0, errorMessage: null });
    try {
      await this.autoUpdater.downloadUpdate();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err ?? 'Download failed');
      this.setState({ status: 'error', errorMessage: msg });
    }
  }

  installUpdate(): void {
    if (!this.isPackaged || this.state.status !== 'downloaded') {
      return;
    }
    this.onBeforeInstall?.();
    this.autoUpdater.quitAndInstall(false, true);
  }
}
