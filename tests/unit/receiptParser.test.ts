import { describe, expect, it } from 'vitest';
import { parseBankReceiptText } from '../../src/shared/receiptParser';

describe('bank receipt OCR parser', () => {
  it('parses Techcombank transfer success screenshot text accurately without confusing account numbers', () => {
    const raw = `
      TECHCOMBANK
      Chuyển tiền thành công
      VND 185,000
      Đến tài khoản
      NGUYEN VAN B
      19036451234011
      Lời nhắn
      An trua nhom cong ty
      Thời gian
      08 thg 12, 2026 lúc 12:15
      Mã giao dịch
      FT26342998877
    `;
    const parsed = parseBankReceiptText(raw, new Date(2026, 11, 8, 9, 0));
    expect(parsed.bankHint).toBe('Techcombank');
    expect(parsed.type).toBe('expense');
    expect(parsed.amount).toBe(185000);
    expect(parsed.occurredAt).toBe('2026-12-08T12:15');
    expect(parsed.referenceCode).toBe('FT26342998877');
    expect(parsed.note).toContain('An trua nhom cong ty');
    expect(parsed.fingerprint).toBe('ref:FT26342998877');
  });

  it('detects incoming receipts and dd/mm/yyyy timestamps cleanly', () => {
    const raw = `
      Bạn đã nhận tiền thành công
      Số tiền: +2,500,000 VND
      Thời gian: 08/12/2026 14:40:22
      Nội dung: Hoan tien an uong
      Số tham chiếu: FT26342111222
    `;
    const parsed = parseBankReceiptText(raw);
    expect(parsed.type).toBe('income');
    expect(parsed.amount).toBe(2500000);
    expect(parsed.occurredAt).toBe('2026-12-08T14:40');
    expect(parsed.note).toBe('Hoan tien an uong');
    expect(parsed.referenceCode).toBe('FT26342111222');
  });

  it('handles dot-separated amounts and HH:mm dd/mm/yyyy order', () => {
    const raw = `
      Thanh toán thành công
      150.000 đ
      09:05 - 07/12/2026
      Diễn giải: Ca phe sang
    `;
    const parsed = parseBankReceiptText(raw);
    expect(parsed.type).toBe('expense');
    expect(parsed.amount).toBe(150000);
    expect(parsed.occurredAt).toBe('2026-12-07T09:05');
    expect(parsed.note).toBe('Ca phe sang');
  });

  it('falls back safely when receipt text lacks amount or date', () => {
    const refNow = new Date(2026, 11, 8, 10, 30);
    const parsed = parseBankReceiptText('Ảnh mờ không rõ số', refNow);
    expect(parsed.amount).toBe(0);
    expect(parsed.type).toBe('expense');
    expect(parsed.occurredAt).toBe('2026-12-08T10:30');
    expect(parsed.fingerprint).toContain('tx:expense:0:2026-12-08T10:30');
  });
});

