import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface AppUpdaterPluginInterface {
  downloadApk(options: { url: string }): Promise<{ filePath: string }>;
  installApk(options?: { filePath?: string }): Promise<{
    installed: boolean;
    permissionRequired: boolean;
  }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (data: { percent: number }) => void,
  ): Promise<PluginListenerHandle>;
}

const AppUpdater = registerPlugin<AppUpdaterPluginInterface>('AppUpdater');

export function isNativeAndroidUpdaterAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function downloadAndroidUpdateApk(
  url: string,
  onProgress?: (percent: number) => void,
): Promise<string> {
  if (!isNativeAndroidUpdaterAvailable()) {
    throw new Error('Android APK updater only works on Android');
  }
  let handle: PluginListenerHandle | undefined;
  if (onProgress) {
    handle = await AppUpdater.addListener('downloadProgress', (d) => {
      onProgress(Math.max(0, Math.min(100, Math.round(Number(d?.percent ?? 0)))));
    });
  }
  try {
    const res = await AppUpdater.downloadApk({ url });
    return res.filePath;
  } finally {
    await handle?.remove();
  }
}

export async function installAndroidUpdateApk(
  filePath?: string,
): Promise<{ installed: boolean; permissionRequired: boolean }> {
  if (!isNativeAndroidUpdaterAvailable()) {
    throw new Error('Android APK updater only works on Android');
  }
  return AppUpdater.installApk(filePath ? { filePath } : {});
}

