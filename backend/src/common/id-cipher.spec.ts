import { describe, expect, it } from 'vitest';
import {
  cloakPayload,
  cloakText,
  decodeId,
  encodeId,
  isRef,
  isUuid,
  uncloakPayload,
  uncloakText,
} from './id-cipher';

const UUID = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
const OTHER = 'c56a4180-65aa-42ec-a945-5fd21dec0538';

describe('id cipher', () => {
  it('round-trips a uuid through an opaque ref', () => {
    const ref = encodeId(UUID);
    expect(ref).not.toContain(UUID);
    expect(isRef(ref)).toBe(true);
    expect(isUuid(ref)).toBe(false);
    expect(decodeId(ref)).toBe(UUID);
  });

  it('is deterministic and unique per uuid', () => {
    expect(encodeId(UUID)).toBe(encodeId(UUID));
    expect(encodeId(UUID)).not.toBe(encodeId(OTHER));
  });

  it('leaves non-uuid values alone', () => {
    expect(encodeId('PROD-ABC-123')).toBe('PROD-ABC-123');
    expect(decodeId('PROD-ABC-123')).toBe('PROD-ABC-123');
  });

  it('cloaks nested payloads and restores them', () => {
    const payload = {
      id: UUID,
      name: 'Widget',
      vendor: { id: OTHER, code: 'V-1' },
      items: [{ product_id: UUID, qty: '2.000' }],
      created_at: new Date('2026-01-01T00:00:00Z'),
    };
    const cloaked = cloakPayload(payload) as typeof payload;
    expect(JSON.stringify(cloaked)).not.toContain(UUID);
    expect(JSON.stringify(cloaked)).not.toContain(OTHER);
    expect(cloaked.name).toBe('Widget');
    expect(cloaked.created_at instanceof Date).toBe(true);
    const back = uncloakPayload(cloaked) as typeof payload;
    expect(back.id).toBe(UUID);
    expect(back.vendor.id).toBe(OTHER);
    expect(back.items[0].product_id).toBe(UUID);
  });

  it('cloaks uuids embedded in text and urls', () => {
    const msg = `Product ${UUID} not found`;
    const cloaked = cloakText(msg);
    expect(cloaked).not.toContain(UUID);
    expect(uncloakText(cloaked)).toBe(msg);
    const url = `/api/v1/products/${UUID}/history?page=1`;
    expect(uncloakText(cloakText(url))).toBe(url);
  });
});
