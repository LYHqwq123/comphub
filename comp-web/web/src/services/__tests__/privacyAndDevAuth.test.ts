import { describe, expect, it } from 'vitest';
import {
  maskAccountLabel,
  maskCertificateNo,
  maskIdentifier,
  maskPersonName,
  sanitizeDesensitizedText,
} from '../../utils/privacy';
import { hashDevCode, sha256Hex, verifyDevCode } from '../devAuth';

describe('privacy masking helpers', () => {
  it('masks person names, identifiers, and certificate numbers without leaking raw PII', () => {
    expect(maskPersonName('张')).toBe('*');
    expect(maskPersonName('张三')).toBe('张*');
    expect(maskPersonName('李小明')).toBe('李*明');
    expect(maskPersonName('欧阳修远')).toBe('欧阳*远');

    expect(maskIdentifier('202301010123')).toBe('202****23');
    expect(maskCertificateNo('LN202611220099')).toBe('LN20****099');
    expect(maskAccountLabel('李小明', '202301010123')).toBe('李*明 (202****23)');
    expect(maskAccountLabel('', '')).toBe('省赛认证同学');

    const cleaned = sanitizeDesensitizedText(
      '联系 13812345678 或 test_user@example.com，证件 21010220030101123X',
    );
    expect(cleaned).not.toContain('13812345678');
    expect(cleaned).not.toContain('test_user@example.com');
    expect(cleaned).not.toContain('21010220030101123X');
    expect(cleaned).toContain('138****5678');
  });
});

describe('devAuth SHA-256 & salted multi-round passcode check', () => {
  it('computes standard SHA-256 test vectors cleanly', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('verifies matching salted digest and rejects wrong or empty inputs', () => {
    const fixtureSecret = 'FIXTURE-DEV-CODE-999';
    const expectedHash = hashDevCode(fixtureSecret);

    expect(verifyDevCode(fixtureSecret, expectedHash)).toBe(true);
    expect(verifyDevCode(`  ${fixtureSecret}  `, expectedHash)).toBe(true);
    expect(verifyDevCode('WRONG-CODE', expectedHash)).toBe(false);
    expect(verifyDevCode('', expectedHash)).toBe(false);
    expect(verifyDevCode('   ', expectedHash)).toBe(false);
  });
});
