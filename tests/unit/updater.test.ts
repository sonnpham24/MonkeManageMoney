import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { UpdaterService, type AutoUpdaterLike } from '../../src/main/services/updaterService';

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

