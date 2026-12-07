import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  Check,
  Copy,
  Download,
  ExternalLink,
  Info,
  RefreshCw,
  Smartphone,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatIsoDateTimeToDmy } from '../../shared/dateUtils';
import type { LanServerStatus, SyncConfig, SyncMode } from '../../shared/types';

function formatSyncTimestamp(iso: string | null, neverLabel: string): string {
  if (!iso) return neverLabel;
  return formatIsoDateTimeToDmy(iso);
}

export function PhoneSyncPage() {
  const { dict, notify, bumpDataVersion, settings, refreshAll } = useApp();
  const isMobile = Boolean((window.api as { __isMobile?: boolean } | undefined)?.__isMobile);

  const [serverStatus, setServerStatus] = useState<LanServerStatus>({
    running: false,
    urls: [],
    port: null,
    token: null,
    mode: 'merge',
    apkUrl: 'https://github.com/sonnpham24/MonkeManageMoney/releases/latest/download/MonkeManageMoney.apk',
    lanApkUrl: null,
  });
  const [selectedUrl, setSelectedUrl] = useState<string>('');
  const [apkQrDataUrl, setApkQrDataUrl] = useState<string>('');
  const [pairQrDataUrl, setPairQrDataUrl] = useState<string>('');
  const [togglingServer, setTogglingServer] = useState(false);
  const [deduplicating, setDeduplicating] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [syncConfig, setSyncConfig] = useState<SyncConfig>({
    pairedUrl: null,
    token: null,
    lastSyncedAt: null,
  });
  const [peerUrl, setPeerUrl] = useState('');
  const [pairToken, setPairToken] = useState('');
  const [overwritePhoneFromPc, setOverwritePhoneFromPc] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const syncingRef = useRef(false);
  const scanHandledRef = useRef(false);
  const qrReaderId = 'monke-qr-reader';

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [st, cfg] = await Promise.all([
          window.api.sync.getServerStatus(),
          window.api.sync.getSyncConfig(),
        ]);
        if (!mounted) return;
        setServerStatus(st);
        setSelectedUrl(st.urls[0] ?? '');
        setSyncConfig(cfg);
        setPeerUrl(cfg.pairedUrl ?? '');
        setPairToken(cfg.token ?? '');
      } catch {
        // ignore load errors in partial test environments
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (isMobile || !serverStatus.apkUrl) return;
    let cancelled = false;
    QRCode.toDataURL(serverStatus.apkUrl, {
      width: 196,
      margin: 1,
      color: { dark: '#1C1815', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setApkQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isMobile, serverStatus.apkUrl]);

  useEffect(() => {
    if (isMobile || !serverStatus.running || !selectedUrl || !serverStatus.token) {
      setPairQrDataUrl('');
      return;
    }
    let cancelled = false;
    const payload = JSON.stringify({
      app: 'monke-sync',
      url: selectedUrl,
      token: serverStatus.token,
    });
    QRCode.toDataURL(payload, {
      width: 212,
      margin: 1,
      color: { dark: '#1C1815', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setPairQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isMobile, serverStatus.running, serverStatus.token, selectedUrl]);

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current
          .stop()
          .catch(() => {})
          .finally(() => {
            scannerRef.current?.clear();
            scannerRef.current = null;
          });
      }
    };
  }, []);

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      notify(value, 'info');
    }
  };

  const handleToggleServer = async () => {
    setTogglingServer(true);
    try {
      const next = serverStatus.running
        ? await window.api.sync.stopServer()
        : await window.api.sync.startServer();
      setServerStatus(next);
      setSelectedUrl(next.urls[0] ?? '');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Server error', 'error');
    } finally {
      setTogglingServer(false);
    }
  };

  const handleModeChange = async (nextMode: SyncMode) => {
    try {
      if (window.api.sync.setServerMode) {
        const next = await window.api.sync.setServerMode(nextMode);
        setServerStatus(next);
      } else {
        setServerStatus((prev) => ({ ...prev, mode: nextMode }));
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Mode error', 'error');
    }
  };

  const handleDeduplicate = async () => {
    if (!window.api.sync.deduplicateLocal || deduplicating) return;
    setDeduplicating(true);
    try {
      const res = await window.api.sync.deduplicateLocal();
      const total =
        res.removedCategories +
        res.removedWallets +
        res.removedTransactions +
        res.removedBudgets +
        res.removedRecurring;
      await refreshAll();
      bumpDataVersion();
      notify(`${dict.phoneSync.dedupDone} (${total})`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Deduplicate error', 'error');
    } finally {
      setDeduplicating(false);
    }
  };

  const executeSync = async (targetUrl: string, targetToken: string) => {
    if (syncingRef.current) return;
    const cleanUrl = targetUrl.trim();
    const cleanToken = targetToken.trim().toUpperCase();
    if (!cleanUrl || !cleanToken) {
      notify(dict.phoneSync.invalidQr, 'error');
      return;
    }
    syncingRef.current = true;
    setSyncing(true);
    setScanError(null);
    try {
      const res = overwritePhoneFromPc
        ? await window.api.sync.syncWithPeer(cleanUrl, cleanToken, {
            overwriteLocalFromPeer: true,
          })
        : await window.api.sync.syncWithPeer(cleanUrl, cleanToken);
      const updatedCfg = await window.api.sync.getSyncConfig();
      setSyncConfig(updatedCfg);
      setPeerUrl(updatedCfg.pairedUrl ?? cleanUrl);
      setPairToken(updatedCfg.token ?? cleanToken);
      setOverwritePhoneFromPc(false);
      await refreshAll();
      bumpDataVersion();
      notify(`${dict.phoneSync.syncSuccess} (${res.pushed}/${res.pulled})`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : dict.phoneSync.syncFailed;
      setScanError(msg);
      notify(`${dict.phoneSync.syncFailed}: ${msg}`, 'error');
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  };

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore stop failures
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  const startCamera = async () => {
    setScanError(null);
    scanHandledRef.current = false;
    setScanning(true);
    // Allow React to mount #monke-qr-reader before Html5Qrcode attaches
    setTimeout(async () => {
      try {
        const scanner = new Html5Qrcode(qrReaderId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (scanHandledRef.current) return;
            try {
              const parsed = JSON.parse(decodedText) as {
                app?: string;
                url?: string;
                token?: string;
              };
              if (parsed.app !== 'monke-sync' || !parsed.url || !parsed.token) {
                setScanError(dict.phoneSync.invalidQr);
                return;
              }
              scanHandledRef.current = true;
              setPeerUrl(parsed.url);
              setPairToken(parsed.token);
              void stopCamera();
              void executeSync(parsed.url, parsed.token);
            } catch {
              setScanError(dict.phoneSync.invalidQr);
            }
          },
          () => {},
        );
      } catch (err) {
        setScanning(false);
        setScanError(err instanceof Error ? err.message : dict.phoneSync.syncFailed);
      }
    }, 50);
  };

  const handleManualSync = (e: React.FormEvent) => {
    e.preventDefault();
    void executeSync(peerUrl, pairToken);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-[#C85A32]/12 text-[#C85A32] dark:text-[#F0926E] flex items-center justify-center shrink-0">
          <Smartphone className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
          {dict.phoneSync.title}
        </h1>
      </div>

      {!isMobile ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* QR 1: Install Android APK */}
          <section className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Download className="h-4 w-4 text-[#C85A32]" />
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                  {dict.phoneSync.installTitle}
                </h2>
              </div>
              <span
                title={dict.phoneSync.installDesc}
                aria-label={dict.phoneSync.installDesc}
                className="text-stone-400 hover:text-[#C85A32] cursor-help"
              >
                <Info className="h-4 w-4" />
              </span>
            </div>

            <div className="flex flex-col items-center justify-center py-2">
              {apkQrDataUrl ? (
                <div className="p-3 rounded-2xl bg-white border border-[#EAE2D7] shadow-2xs">
                  <img
                    src={apkQrDataUrl}
                    alt="APK Download QR"
                    className="w-48 h-48 block"
                  />
                </div>
              ) : (
                <div className="w-48 h-48 rounded-2xl bg-stone-100 dark:bg-[#231D19] animate-pulse" />
              )}
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-[#EAE2D7] dark:border-[#2A231F] bg-[#FBF9F5] dark:bg-[#14110F] px-3 py-2">
              <span className="text-xs font-mono text-stone-600 dark:text-stone-300 truncate flex-1">
                {serverStatus.apkUrl}
              </span>
              <button
                type="button"
                onClick={() => void copyValue('apkUrl', serverStatus.apkUrl)}
                className="p-1.5 rounded-lg text-stone-500 hover:text-[#C85A32] hover:bg-stone-200/60 dark:hover:bg-[#26201C] transition-colors cursor-pointer"
                title={serverStatus.apkUrl}
              >
                {copiedKey === 'apkUrl' ? (
                  <Check className="h-3.5 w-3.5 text-[#C85A32]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
              <a
                href={serverStatus.apkUrl}
                target="_blank"
                rel="noreferrer"
                className="p-1.5 rounded-lg text-stone-500 hover:text-[#C85A32] hover:bg-stone-200/60 dark:hover:bg-[#26201C] transition-colors"
                title="APK"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </section>

          {/* QR 2: Wi-Fi LAN 2-Way Sync */}
          <section className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {serverStatus.running ? (
                  <Wifi className="h-4 w-4 text-[#C85A32]" />
                ) : (
                  <WifiOff className="h-4 w-4 text-stone-400" />
                )}
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                  {dict.phoneSync.lanServerTitle}
                </h2>
              </div>
              <span
                title={dict.phoneSync.scanOnPhoneHint}
                aria-label={dict.phoneSync.scanOnPhoneHint}
                className="text-stone-400 hover:text-[#C85A32] cursor-help"
              >
                <Info className="h-4 w-4" />
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${
                  serverStatus.running
                    ? 'bg-[#C85A32]/12 text-[#C85A32] dark:text-[#F0926E]'
                    : 'bg-stone-100 dark:bg-[#231D19] text-stone-500 dark:text-stone-400'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    serverStatus.running ? 'bg-[#C85A32] animate-pulse' : 'bg-stone-400'
                  }`}
                />
                {serverStatus.running
                  ? dict.phoneSync.serverRunning
                  : dict.phoneSync.serverStopped}
              </span>

              <button
                type="button"
                disabled={togglingServer}
                onClick={() => void handleToggleServer()}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                  serverStatus.running
                    ? 'border border-[#EAE2D7] dark:border-[#2A231F] bg-[#FBF9F5] dark:bg-[#14110F] text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#26201C]'
                    : 'bg-[#C85A32] hover:bg-[#B24B26] text-white shadow-sm shadow-[#C85A32]/20'
                }`}
              >
                {serverStatus.running ? (
                  <>
                    <WifiOff className="h-4 w-4" />
                    <span>{dict.phoneSync.stopServer}</span>
                  </>
                ) : (
                  <>
                    <Wifi className="h-4 w-4" />
                    <span>{dict.phoneSync.startServer}</span>
                  </>
                )}
              </button>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                {dict.phoneSync.syncModeLabel}
              </label>
              <select
                value={serverStatus.mode ?? 'merge'}
                onChange={(e) => void handleModeChange(e.target.value as SyncMode)}
                aria-label={dict.phoneSync.syncModeLabel}
                title={dict.phoneSync.modeHint}
                className="w-full rounded-xl border border-[#EAE2D7] dark:border-[#2A231F] bg-[#FBF9F5] dark:bg-[#14110F] px-3 py-2 text-xs font-medium text-stone-800 dark:text-stone-200"
              >
                <option value="merge">{dict.phoneSync.modeMerge}</option>
                <option value="adopt_phone">{dict.phoneSync.modeAdoptPhone}</option>
                <option value="push_pc">{dict.phoneSync.modePushPc}</option>
              </select>
            </div>

            {serverStatus.running && pairQrDataUrl ? (
              <div className="space-y-3">
                <div className="flex justify-center">
                  <div className="p-3 rounded-2xl bg-white border border-[#EAE2D7] shadow-2xs">
                    <img
                      src={pairQrDataUrl}
                      alt="LAN Pair QR"
                      className="w-52 h-52 block"
                    />
                  </div>
                </div>

                {serverStatus.urls.length > 1 && (
                  <select
                    value={selectedUrl}
                    onChange={(e) => setSelectedUrl(e.target.value)}
                    aria-label={dict.phoneSync.lanAddressLabel}
                    className="w-full rounded-xl border border-[#EAE2D7] dark:border-[#2A231F] bg-[#FBF9F5] dark:bg-[#14110F] px-3 py-2 text-xs font-mono text-stone-800 dark:text-stone-200"
                  >
                    {serverStatus.urls.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[#EAE2D7] dark:border-[#2A231F] bg-[#FBF9F5] dark:bg-[#14110F] px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-stone-400">
                        {dict.phoneSync.lanAddressLabel}
                      </div>
                      <div className="font-mono font-semibold text-stone-800 dark:text-stone-200 truncate">
                        {selectedUrl}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyValue('lanUrl', selectedUrl)}
                      className="p-1.5 rounded-lg text-stone-500 hover:text-[#C85A32] cursor-pointer shrink-0"
                    >
                      {copiedKey === 'lanUrl' ? (
                        <Check className="h-3.5 w-3.5 text-[#C85A32]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="rounded-xl border border-[#EAE2D7] dark:border-[#2A231F] bg-[#FBF9F5] dark:bg-[#14110F] px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-stone-400">
                        {dict.phoneSync.pairTokenLabel}
                      </div>
                      <div className="font-mono font-bold tracking-wider text-sm text-[#C85A32] dark:text-[#F0926E] tabular-nums">
                        {serverStatus.token}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyValue('token', serverStatus.token ?? '')}
                      className="p-1.5 rounded-lg text-stone-500 hover:text-[#C85A32] cursor-pointer shrink-0"
                    >
                      {copiedKey === 'token' ? (
                        <Check className="h-3.5 w-3.5 text-[#C85A32]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#EAE2D7] dark:border-[#2A231F] bg-[#FBF9F5]/60 dark:bg-[#14110F]/60 h-52 flex flex-col items-center justify-center gap-2 text-stone-400">
                <Wifi className="h-8 w-8 opacity-40" />
                <span className="text-xs font-medium">{dict.phoneSync.serverStopped}</span>
              </div>
            )}

            <div className="text-xs text-stone-500 dark:text-stone-400 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EAE2D7] dark:border-[#2A231F]">
              <div>
                <span>{dict.phoneSync.lastSynced}: </span>
                <span className="font-medium tabular-nums">
                  {formatSyncTimestamp(syncConfig.lastSyncedAt, dict.phoneSync.neverSynced)}
                </span>
              </div>
              <button
                type="button"
                disabled={deduplicating}
                onClick={() => void handleDeduplicate()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#EAE2D7] dark:border-[#2A231F] px-2.5 py-1 text-[11px] font-semibold text-stone-600 dark:text-stone-300 hover:text-[#C85A32] hover:border-[#C85A32]/50 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" />
                <span>{dict.phoneSync.dedupBtn}</span>
              </button>
            </div>
          </section>
        </div>
      ) : (
        /* Mobile Android View */
        <section className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              {dict.phoneSync.mobileSectionTitle}
            </h2>
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400 tabular-nums">
              {settings.primaryCurrency}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {!scanning ? (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] text-white font-semibold py-2.5 px-4 text-sm shadow-sm shadow-[#C85A32]/20 cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>{dict.phoneSync.scanQrBtn}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#EAE2D7] dark:border-[#2A231F] bg-[#FBF9F5] dark:bg-[#14110F] text-stone-700 dark:text-stone-200 font-semibold py-2.5 px-4 text-sm cursor-pointer"
              >
                <CameraOff className="h-4 w-4" />
                <span>{dict.phoneSync.stopCameraBtn}</span>
              </button>
            )}
          </div>

          {scanning && (
            <div className="overflow-hidden rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-black">
              <div id={qrReaderId} className="w-full" />
            </div>
          )}

          {scanError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {scanError}
            </div>
          )}

          <form onSubmit={handleManualSync} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                {dict.phoneSync.peerUrlLabel}
              </label>
              <input
                type="url"
                value={peerUrl}
                onChange={(e) => setPeerUrl(e.target.value)}
                placeholder="http://192.168.1.10:51234"
                className="w-full rounded-xl border border-[#EAE2D7] dark:border-[#2A231F] bg-[#FBF9F5] dark:bg-[#14110F] px-3 py-2.5 text-sm font-mono text-stone-900 dark:text-stone-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                {dict.phoneSync.tokenInputLabel}
              </label>
              <input
                type="text"
                value={pairToken}
                onChange={(e) => setPairToken(e.target.value.toUpperCase())}
                placeholder="ABC123"
                maxLength={12}
                className="w-full rounded-xl border border-[#EAE2D7] dark:border-[#2A231F] bg-[#FBF9F5] dark:bg-[#14110F] px-3 py-2.5 text-sm font-mono uppercase tracking-wider text-stone-900 dark:text-stone-100"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-stone-600 dark:text-stone-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={overwritePhoneFromPc}
                onChange={(e) => setOverwritePhoneFromPc(e.target.checked)}
                className="rounded border-stone-300 text-[#C85A32] focus:ring-[#C85A32]"
              />
              <span>{dict.phoneSync.overwritePhoneOption}</span>
            </label>

            <button
              type="submit"
              disabled={syncing || !peerUrl.trim() || !pairToken.trim()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-[#C85A32] dark:hover:bg-[#B24B26] text-white font-semibold py-2.5 px-4 text-sm disabled:opacity-45 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? dict.phoneSync.syncing : dict.phoneSync.syncNowBtn}</span>
            </button>
          </form>

          <div className="text-xs text-stone-500 dark:text-stone-400 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EAE2D7] dark:border-[#2A231F]">
            <div>
              <span>{dict.phoneSync.lastSynced}: </span>
              <span className="font-medium tabular-nums">
                {formatSyncTimestamp(syncConfig.lastSyncedAt, dict.phoneSync.neverSynced)}
              </span>
            </div>
            <button
              type="button"
              disabled={deduplicating}
              onClick={() => void handleDeduplicate()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#EAE2D7] dark:border-[#2A231F] px-2.5 py-1 text-[11px] font-semibold text-stone-600 dark:text-stone-300 hover:text-[#C85A32] cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="h-3 w-3" />
              <span>{dict.phoneSync.dedupBtn}</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

