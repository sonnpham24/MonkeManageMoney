import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { UpdaterService, type AutoUpdaterLike } from '../../src/main/services/updaterService';
import {
  MobileUpdaterController,
  compareSemver,
  parseGitHubLatestRelease,
} from '../../src/shared/androidUpdaterUtils';

class MockAutoUpdater extends EventEmitter implements AutoUpdaterLike {
  autoDownload = true;
  autoInstallOnAppQuit = true;
  checkBehavior: 'available' | 'none' | 'error' = 'none';
  quitAndInstallSpy = vi.fn();

  async checkForUpdates(): Promise<void> {
    this.emit('checking-for-update');
    if (this.checkBehavior === 'error') {
      const err = new Error('Network offline');
      this.emit('error', err);
      throw err;
    }
    if (this.checkBehavior === 'available') {
      this.emit('update-available', {
        version: '1.0.1',
        releaseNotes: '<p>Fix bug &amp; improve speed</p>',
      });
    } else {
      this.emit('update-not-available');
    }
  }

  async downloadUpdate(): Promise<void> {
    this.emit('download-progress', { percent: 42.4 });
    this.emit('update-downloaded', { version: '1.0.1' });
  }

  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void {
    this.quitAndInstallSpy(isSilent, isForceRunAfter);
  }
}

describe('UpdaterService', () => {
  it('disables autoDownload/autoInstallOnAppQuit and handles unpackaged mode safely', async () => {
    const mock = new MockAutoUpdater();
    const svc = new UpdaterService({
      autoUpdater: mock,
      isPackaged: false,
      currentVersion: '1.0.0',
    });

    expect(mock.autoDownload).toBe(false);
    expect(mock.autoInstallOnAppQuit).toBe(false);

    const silentState = await svc.checkForUpdates(true);
    expect(silentState.status).toBe('idle');

    const manualState = await svc.checkForUpdates(false);
    expect(manualState.status).toBe('not-packaged');
  });

  it('swallows network errors silently during startup check and surfaces them on manual check', async () => {
    const mock = new MockAutoUpdater();
    mock.checkBehavior = 'error';
    const svc = new UpdaterService({
      autoUpdater: mock,
      isPackaged: true,
      currentVersion: '1.0.0',
    });

    const silentState = await svc.checkForUpdates(true);
    expect(silentState.status).toBe('idle');
    expect(silentState.errorMessage).toBeNull();

    const manualState = await svc.checkForUpdates(false);
    expect(manualState.status).toBe('error');
    expect(manualState.errorMessage).toContain('Network offline');
  });

  it('runs check -> available -> download -> downloaded -> install lifecycle cleanly', async () => {
    const mock = new MockAutoUpdater();
    mock.checkBehavior = 'available';
    const onBeforeInstall = vi.fn();
    const svc = new UpdaterService({
      autoUpdater: mock,
      isPackaged: true,
      currentVersion: '1.0.0',
      onBeforeInstall,
    });

    // Guard: installUpdate must do nothing before downloaded
    svc.installUpdate();
    expect(mock.quitAndInstallSpy).not.toHaveBeenCalled();

    const available = await svc.checkForUpdates(false);
    expect(available.status).toBe('available');
    expect(available.availableVersion).toBe('1.0.1');
    expect(available.releaseNotes).toBe('Fix bug &amp; improve speed');

    await svc.downloadUpdate();
    expect(svc.getState().status).toBe('downloaded');
    expect(svc.getState().downloadPercent).toBe(100);

    svc.installUpdate();
    expect(onBeforeInstall).toHaveBeenCalledTimes(1);
    expect(mock.quitAndInstallSpy).toHaveBeenCalledWith(false, true);
  });
});

describe('Android MobileUpdaterController & GitHub release helpers', () => {
  it('compares semver strings and parses GitHub release APK asset cleanly', () => {
    expect(compareSemver('v1.7.0', '1.6.0')).toBe(1);
    expect(compareSemver('1.6.0', 'v1.6.0')).toBe(0);
    expect(compareSemver('1.5.9', '1.6.0')).toBe(-1);

    const parsed = parseGitHubLatestRelease({
      tag_name: 'v1.7.0',
      body: 'Auto-update support',
      assets: [
        { name: 'MonkeManageMoney-Setup-1.7.0.exe', browser_download_url: 'https://example.com/setup.exe' },
        { name: 'MonkeManageMoney.apk', browser_download_url: 'https://example.com/MonkeManageMoney.apk' },
      ],
    });
    expect(parsed).toEqual({
      version: '1.7.0',
      releaseNotes: 'Auto-update support',
      apkUrl: 'https://example.com/MonkeManageMoney.apk',
    });
  });

  it('handles silent checks, APK download progress, permission prompt fallback, and install cleanly', async () => {
    let shouldFail = true;
    let permNeeded = true;
    const installSpy = vi.fn().mockImplementation(async () => ({
      installed: !permNeeded,
      permissionRequired: permNeeded,
    }));

    const controller = new MobileUpdaterController({
      isNativeAndroid: true,
      currentVersion: '1.6.0',
      fetchLatestRelease: async () => {
        if (shouldFail) throw new Error('Offline');
        return {
          version: '1.7.0',
          releaseNotes: 'In-app Android update',
          apkUrl: 'https://example.com/MonkeManageMoney.apk',
        };
      },
      downloadApk: async (_url, onProgress) => {
        onProgress(55);
        return '/cache/updates/MonkeManageMoney-update.apk';
      },
      installApk: installSpy,
    });

    // Silent check hides network errors
    const silentErr = await controller.checkForUpdates(true);
    expect(silentErr.status).toBe('idle');

    // Manual check shows update available when online
    shouldFail = false;
    const avail = await controller.checkForUpdates(false);
    expect(avail.status).toBe('available');
    expect(avail.availableVersion).toBe('1.7.0');

    // Download moves to downloaded
    await controller.downloadUpdate();
    expect(controller.getState().status).toBe('downloaded');
    expect(controller.getState().downloadPercent).toBe(100);

    // Install when permission not yet granted keeps 'downloaded' status with hint flag
    await controller.installUpdate();
    expect(controller.getState().status).toBe('downloaded');
    expect(controller.getState().errorMessage).toBe('INSTALL_PERMISSION_REQUIRED');

    // Retry install after user grants permission
    permNeeded = false;
    await controller.installUpdate();
    expect(controller.getState().status).toBe('downloaded');
    expect(controller.getState().errorMessage).toBeNull();
    expect(installSpy).toHaveBeenCalledWith('/cache/updates/MonkeManageMoney-update.apk');
  });
});

