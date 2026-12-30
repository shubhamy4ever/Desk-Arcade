export interface ValidationResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

/**
 * Safely parses and validates user-supplied JSON packs without throwing or crashing the Host.
 */
export function parseJsonPackSafely<T>(
  raw: string,
  validator: (parsed: unknown) => ValidationResult<T>,
  maxBytes = 250_000
): ValidationResult<T> {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, error: 'Pack content is empty.' };
  }
  if (raw.length > maxBytes) {
    return { ok: false, error: `Pack is too large (max ${Math.round(maxBytes / 1000)} KB).` };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON syntax';
    return { ok: false, error: `Invalid JSON: ${msg}` };
  }
  try {
    return validator(parsed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid pack schema';
    return { ok: false, error: `Schema error: ${msg}` };
  }
}

export function validateStringListPack(parsed: unknown): ValidationResult<string[]> {
  if (!Array.isArray(parsed)) {
    return { ok: false, error: 'Expected a JSON array of strings.' };
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of parsed) {
    if (typeof item !== 'string') {
      return { ok: false, error: 'Every entry in the pack must be a string.' };
    }
    const clean = item.trim().toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  if (out.length === 0) {
    return { ok: false, error: 'Pack must contain at least one valid entry.' };
  }
  return { ok: true, data: out };
}

