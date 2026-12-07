import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import type { Db } from '../db/database';
import { applyIncomingSyncDataset } from './syncService';
import type { LanServerStatus, SyncDataset, SyncMode } from '../../shared/types';

const DEFAULT_APK_GITHUB_URL =
  'https://github.com/sonnpham24/MonkeManageMoney/releases/latest/download/MonkeManageMoney.apk';

export function getLanIPv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const iface of list) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return ips.sort((a, b) => {
    const score = (ip: string) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);
    return score(a) - score(b);
  });
}

function generatePairToken(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function tokensMatch(provided: string | undefined, expected: string | null): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided.trim().toUpperCase(), 'utf8');
  const b = Buffer.from(expected.trim().toUpperCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function readJsonBody(req: http.IncomingMessage, maxBytes = 20 * 1024 * 1024): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

export class LanSyncServer {
  private server: http.Server | null = null;
  private port: number | null = null;
  private token: string | null = null;
  private mode: SyncMode = 'merge';
  private exchangeQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly db: Db,
    private readonly onSynced?: () => void,
    private readonly apkUrl: string = DEFAULT_APK_GITHUB_URL,
    private readonly onBeforeAdoptPhone?: () => void,
  ) {}

  setMode(mode: SyncMode): LanServerStatus {
    this.mode = mode;
    return this.getStatus();
  }

  getStatus(): LanServerStatus {
    const running = this.server !== null && this.port !== null;
    const ips = running ? getLanIPv4Addresses() : [];
    const urls = running
      ? (ips.length > 0 ? ips : ['127.0.0.1']).map((ip) => `http://${ip}:${this.port}`)
      : [];
    return {
      running,
      urls,
      port: this.port,
      token: this.token,
      mode: this.mode,
      apkUrl: this.apkUrl,
      lanApkUrl: null,
    };
  }

  async start(preferredPort = 0): Promise<LanServerStatus> {
    if (this.server) return this.getStatus();

    const token = generatePairToken();
    const server = http.createServer(async (req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Sync-Token');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      const providedToken = req.headers['x-sync-token'];
      const tokenStr = Array.isArray(providedToken) ? providedToken[0] : providedToken;
      if (!tokensMatch(tokenStr, this.token)) {
        res.statusCode = 401;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: false, error: 'UNAUTHORIZED' }));
        return;
      }

      if (req.method === 'GET' && req.url === '/api/sync/ping') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, app: 'MonkeManageMoney' }));
        return;
      }

      if (req.method === 'POST' && req.url === '/api/sync/exchange') {
        try {
          const body = (await readJsonBody(req)) as { dataset?: SyncDataset };
          if (!body || !body.dataset) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'MISSING_DATASET' }));
            return;
          }

          const result = await new Promise<{ merged: SyncDataset; appliedCount: number }>(
            (resolve, reject) => {
              this.exchangeQueue = this.exchangeQueue.then(async () => {
                try {
                  if (this.mode === 'adopt_phone') {
                    this.onBeforeAdoptPhone?.();
                  }
                  const out = applyIncomingSyncDataset(this.db, body.dataset!, this.mode);
                  resolve(out);
                } catch (e) {
                  reject(e);
                }
              });
            },
          );

          this.onSynced?.();
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              ok: true,
              syncedAt: new Date().toISOString(),
              appliedCount: result.appliedCount,
              dataset: result.merged,
            }),
          );
        } catch (err) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              ok: false,
              error: err instanceof Error ? err.message : 'SYNC_FAILED',
            }),
          );
        }
        return;
      }

      res.statusCode = 404;
      res.end('Not found');
    });

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(preferredPort, '0.0.0.0', () => {
        server.off('error', reject);
        resolve();
      });
    });

    const addr = server.address();
    this.server = server;
    this.port = typeof addr === 'object' && addr ? addr.port : preferredPort;
    this.token = token;
    return this.getStatus();
  }

  async stop(): Promise<LanServerStatus> {
    if (!this.server) return this.getStatus();
    const srv = this.server;
    this.server = null;
    this.port = null;
    this.token = null;
    await new Promise<void>((resolve) => {
      srv.close(() => resolve());
    });
    return this.getStatus();
  }
}

