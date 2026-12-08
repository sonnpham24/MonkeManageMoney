import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface NativeSharedReceiptEvent {
  rawText: string;
  source: 'android_share';
}

interface ReceiptSharePluginInterface {
  drainSharedReceipts(): Promise<{ items: NativeSharedReceiptEvent[] }>;
  ocrImageDataUrl(options: { dataUrl: string }): Promise<{ rawText: string }>;
  addListener(
    eventName: 'receiptShared',
    listenerFunc: (item: NativeSharedReceiptEvent) => void,
  ): Promise<PluginListenerHandle>;
}

const ReceiptShare = registerPlugin<ReceiptSharePluginInterface>('ReceiptShare');

export function isNativeAndroidReceiptOcrAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function drainNativeSharedReceipts(): Promise<NativeSharedReceiptEvent[]> {
  if (!isNativeAndroidReceiptOcrAvailable()) return [];
  try {
    const res = await ReceiptShare.drainSharedReceipts();
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    return [];
  }
}

export async function ocrNativeImageDataUrl(dataUrl: string): Promise<string> {
  if (!isNativeAndroidReceiptOcrAvailable()) {
    throw new Error('Native Android OCR is only available inside the Android app');
  }
  const res = await ReceiptShare.ocrImageDataUrl({ dataUrl });
  return res?.rawText ?? '';
}

export async function subscribeNativeSharedReceipts(
  cb: (item: NativeSharedReceiptEvent) => void,
): Promise<() => void> {
  if (!isNativeAndroidReceiptOcrAvailable()) return () => {};
  const handle = await ReceiptShare.addListener('receiptShared', cb);
  return () => {
    void handle.remove();
  };
}

