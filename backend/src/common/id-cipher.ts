import { createCipheriv, createDecipheriv, createHmac, createHash } from 'crypto';

/**
 * Public-facing record identifiers.
 *
 * Raw database UUIDs never leave the API. Every UUID is replaced with an
 * opaque, deterministic token ("ref") on the way out and translated back to
 * the real UUID on the way in, so the frontend can keep using ids as plain
 * strings without ever seeing internal database keys.
 *
 * Deterministic (same UUID -> same ref) so React keys, caches and comparisons
 * keep working. Reversible so incoming refs resolve without a lookup table.
 */

const UUID_RE =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** Base64url of 12-byte iv + 16-byte tag + 16-byte ciphertext = 60 chars. */
const REF_RE = /^ref_[A-Za-z0-9_-]{58,64}$/;
const PREFIX = 'ref_';

function secret(): Buffer {
  const raw =
    process.env.ID_CLOAK_SECRET ?? process.env.JWT_SECRET ?? 'dev-secret';
  return createHash('sha256').update(raw).digest();
}

let cachedKey: Buffer | null = null;
function key(): Buffer {
  if (!cachedKey) cachedKey = secret();
  return cachedKey;
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function isRef(value: unknown): value is string {
  return typeof value === 'string' && REF_RE.test(value);
}

const encodeCache = new Map<string, string>();
const decodeCache = new Map<string, string>();

/** UUID -> opaque public ref. Non-UUID input is returned untouched. */
export function encodeId(value: string): string {
  if (!isUuid(value)) return value;
  const hit = encodeCache.get(value);
  if (hit) return hit;

  const bytes = Buffer.from(value.replace(/-/g, ''), 'hex');
  // Deterministic IV derived from the value itself (keeps refs stable).
  const iv = createHmac('sha256', key()).update(bytes).digest().subarray(0, 12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([cipher.update(bytes), cipher.final()]);
  const ref =
    PREFIX + Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64url');

  encodeCache.set(value, ref);
  decodeCache.set(ref, value);
  return ref;
}

/** Opaque public ref -> UUID. Anything else is returned untouched. */
export function decodeId(value: string): string {
  if (!isRef(value)) return value;
  const hit = decodeCache.get(value);
  if (hit) return hit;

  try {
    const buf = Buffer.from(value.slice(PREFIX.length), 'base64url');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', key(), iv);
    decipher.setAuthTag(tag);
    const out = Buffer.concat([decipher.update(data), decipher.final()]).toString('hex');
    if (out.length !== 32) return value;
    const uuid = `${out.slice(0, 8)}-${out.slice(8, 12)}-${out.slice(12, 16)}-${out.slice(
      16,
      20,
    )}-${out.slice(20)}`;
    decodeCache.set(value, uuid);
    encodeCache.set(uuid, value);
    return uuid;
  } catch {
    return value;
  }
}

/** Replaces every UUID found anywhere inside free text (error messages, urls). */
export function cloakText(text: string): string {
  return text.replace(
    /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g,
    (m) => encodeId(m),
  );
}

/** Replaces every public ref found anywhere inside free text (urls). */
export function uncloakText(text: string): string {
  return text.replace(/ref_[A-Za-z0-9_-]{58,64}/g, (m) => decodeId(m));
}

function isPlainContainer(value: unknown): boolean {
  if (value === null || typeof value !== 'object') return false;
  if (value instanceof Date || value instanceof Buffer) return false;
  const proto = Object.getPrototypeOf(value);
  return Array.isArray(value) || proto === Object.prototype || proto === null;
}

/**
 * Deep-walks a payload, applying `map` to every string value AND every object
 * key, so identifiers can never escape as map keys (e.g. `{ "<uuid>": 12 }`)
 * or hidden inside free text (notes, json snapshots, file names, urls).
 */
function deepMap(value: unknown, map: (s: string) => string, depth = 0): unknown {
  if (depth > 12) return value;
  if (typeof value === 'string') return map(value);
  if (Array.isArray(value)) return value.map((v) => deepMap(v, map, depth + 1));
  if (isPlainContainer(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[map(k)] = deepMap(v, map, depth + 1);
    }
    return out;
  }
  // Streams / files / buffers pass straight through, untouched.
  if (
    value &&
    typeof value === 'object' &&
    (Buffer.isBuffer(value) ||
      typeof (value as { pipe?: unknown }).pipe === 'function' ||
      typeof (value as { getStream?: unknown }).getStream === 'function')
  ) {
    return value;
  }
  // Class instances (entities) — mutate in place, keeps getters/serializers.
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const obj = value as Record<string, unknown>;
    for (const k of Object.keys(obj)) {
      const v = obj[k];
      const mapped = map(k);
      const next =
        typeof v === 'string' ? map(v) : v && typeof v === 'object' ? deepMap(v, map, depth + 1) : v;
      if (mapped !== k) {
        delete obj[k];
        obj[mapped] = next;
      } else {
        obj[k] = next;
      }
    }
    return obj;
  }
  return value;
}

/**
 * Outbound: every UUID in the payload becomes an opaque ref — whether it is the
 * whole value (record ids, user_id, product_id, …), an object key, or embedded
 * in a longer string such as a url, a note or a serialised history snapshot.
 */
export function cloakPayload<T>(payload: T): T {
  return deepMap(payload, (s) => (isUuid(s) ? encodeId(s) : cloakText(s))) as T;
}

/** Inbound: every opaque ref in the payload becomes the real UUID. */
export function uncloakPayload<T>(payload: T): T {
  return deepMap(payload, (s) => (isRef(s) ? decodeId(s) : uncloakText(s))) as T;
}

