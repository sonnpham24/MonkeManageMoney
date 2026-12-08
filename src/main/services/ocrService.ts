import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWorker } from 'tesseract.js';
import { parseBankReceiptText } from '../../shared/receiptParser';
import type { ReceiptOcrResult } from '../../shared/types';

function unpackAsarPath(filePath: string): string {
  return filePath.includes('app.asar') && !filePath.includes('app.asar.unpacked')
    ? filePath.replace('app.asar', 'app.asar.unpacked')
    : filePath;
}

function ensureOfflineTessdataDir(): string {
  const targetDir = path.join(os.tmpdir(), 'monke-manage-money-tessdata-v4');
  fs.mkdirSync(targetDir, { recursive: true });

  const langSpecs: Array<{ pkg: string; file: string }> = [
    { pkg: '@tesseract.js-data/vie/4.0.0/vie.traineddata.gz', file: 'vie.traineddata.gz' },
    { pkg: '@tesseract.js-data/eng/4.0.0/eng.traineddata.gz', file: 'eng.traineddata.gz' },
  ];

  for (const spec of langSpecs) {
    const dest = path.join(targetDir, spec.file);
    if (!fs.existsSync(dest)) {
      const resolved = unpackAsarPath(require.resolve(spec.pkg));
      fs.copyFileSync(resolved, dest);
    }
  }

  return targetDir;
}

export async function recognizeReceiptImageDataUrl(dataUrl: string): Promise<ReceiptOcrResult> {
  const base64Match = dataUrl.match(/^data:image\/[a-zA-Z0-9+.-]+;base64,(.+)$/s);
  const buffer = base64Match
    ? Buffer.from(base64Match[1], 'base64')
    : Buffer.from(dataUrl, 'base64');

  if (buffer.length === 0) {
    throw new Error('Empty receipt image');
  }

  const langPath = ensureOfflineTessdataDir();
  const workerPath = unpackAsarPath(require.resolve('tesseract.js/src/worker-script/node/index.js'));
  const worker = await createWorker(['vie', 'eng'], undefined, {
    langPath,
    cacheMethod: 'none',
    gzip: true,
    workerPath,
  });

  try {
    const res = await worker.recognize(buffer);
    const rawText = res.data.text ?? '';
    const parsed = parseBankReceiptText(rawText);
    return {
      rawText,
      parsed: {
        type: parsed.type,
        amount: parsed.amount,
        occurredAt: parsed.occurredAt,
        note: parsed.note,
        referenceCode: parsed.referenceCode,
        fingerprint: parsed.fingerprint,
        bankHint: parsed.bankHint,
      },
    };
  } finally {
    await worker.terminate();
  }
}
