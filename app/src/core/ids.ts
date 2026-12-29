let last = 0;
let seq = 0;

/** UUID версії 7: впорядкований за часом створення (AD-6). */
export function newId(now = Date.now()): string {
  // 4096 номерів на мілісекунду; коли скінчилися, позичаємо наступну
  if (now <= last) { if (++seq > 0xfff) { last++; seq = 0; } } else { last = now; seq = 0; }
  const b = crypto.getRandomValues(new Uint8Array(16));
  let t = last;
  for (let i = 5; i >= 0; i--) { b[i] = t % 256; t = Math.floor(t / 256); }
  b[6] = 0x70 | ((seq >> 8) & 0x0f);
  b[7] = seq & 0xff;
  b[8] = 0x80 | (b[8]! & 0x3f);
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
