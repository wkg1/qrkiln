import { cents } from '../src/pricing'
import type { ProofOptions } from '../src/proof'

export const proofBytes = 8 * 1024

function caption(value: unknown, limit: number) {
  if (typeof value !== 'string' ||
      /[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069\ud800-\udfff]/u.test(value)) {
    throw new RangeError('caption')
  }
  const clean = value.trim().normalize('NFC')
  if (Array.from(clean).length > limit) throw new RangeError('caption')
  return clean
}

function charge(value: unknown) {
  if (typeof value !== 'string' || value !== value.trim()) throw new RangeError('price')
  // Use the same fixed-point conversion as the studio. Both amounts are
  // explicit, including zero shipping. JSON numbers lose lexical precision.
  return Number(cents(value, true)) / 100
}

/** A customer-facing allowlist. No rates, defaults for charges or job data. */
export function readProofOptions(source: string): ProofOptions {
  if (typeof source !== 'string' || Buffer.byteLength(source, 'utf8') > proofBytes) throw new RangeError('limit')
  let decoded: unknown
  try {
    decoded = JSON.parse(source)
  } catch {
    // A native JSON syntax error may include customer text.
    throw new RangeError('json')
  }
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) throw new RangeError('fields')
  const row = decoded as Record<string, unknown>
  const keys = ['lang', 'shop', 'reference', 'currency', 'showPrice']
  if (row.showPrice === true) keys.push('unit', 'shipping')
  if (Object.keys(row).length !== keys.length || keys.some(k => !Object.hasOwn(row,k))) {
    throw new RangeError('fields')
  }
  // JSON.parse keeps only the last value of a duplicate property. Count
  // quoted keys in the already validated flat document, including escaped
  // spellings. Colons and escaped quotes in a shop name are harmless.
  let keyCount = 0
  for (const token of source.matchAll(/"(?:[^"\\]|\\[\s\S])*"[ \t\r\n]*/g)) {
    if (source[token.index + token[0].length] === ':') keyCount++
  }
  if (keyCount !== keys.length) throw new RangeError('fields')
  const { lang, currency, showPrice } = row
  if ((lang !== 'zh' && lang !== 'en') || typeof showPrice !== 'boolean' ||
      (currency !== 'CNY' && currency !== 'USD' && currency !== 'EUR' && currency !== 'GBP')) {
    throw new RangeError('fields')
  }
  return {
    lang, currency, showPrice,
    shop: caption(row.shop, 36), reference: caption(row.reference, 24),
    unit: showPrice ? charge(row.unit) : 0, shipping: showPrice ? charge(row.shipping) : 0,
  }
}
