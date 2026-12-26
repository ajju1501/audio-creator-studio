/** A file name that is safe on Windows, macOS and Linux. Keeps letters of every script. */
export function safeName(name: string, fallback: string): string {
  let clean = name.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^[-\p{M}]+|-+$/gu, '');
  // Leave room for a prefix and extension inside the common 255 byte limit.
  const encoder = new TextEncoder();
  const whole = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(clean)];
  while (encoder.encode(clean).length > 120) { whole.pop(); clean = whole.map((s) => s.segment).join(''); }
  clean = clean.replace(/-+$/, '');
  if (!clean || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(clean)) return clean ? `${clean}-1` : fallback;
  return clean;
}

/** Adds -2, -3 and so on to repeated names, ignoring case. */
export function uniqueNames(names: string[], fallback: string): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const base = safeName(name, fallback);
    let out = base;
    for (let i = 2; used.has(out.toLowerCase()); i++) out = `${base}-${i}`;
    used.add(out.toLowerCase());
    return out;
  });
}
