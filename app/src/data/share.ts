/**
 * Дерево, запечатане родинним паролем просто в сторінці: <script id="sealed" data-…>вміст</script>.
 * Сторінку можна надіслати файлом або викласти за посиланням: без пароля в ній видно лише екран входу.
 */
export interface Lock { id: string; salt: string; iv: string }
export interface Sealed extends Lock { data: string }

const ROUNDS = 600_000;
const to64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const from64 = (s: string) => { const raw = atob(s.trim()), u = new Uint8Array(raw.length); for (let i = 0; i < u.length; i++) u[i] = raw.charCodeAt(i); return u; };
const through = async (u: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(by)).arrayBuffer());

/** Телефон сам ставить велику літеру й зайвий пробіл: на пароль це не впливає. */
export const plain = (s: string) => s.normalize('NFC').toLowerCase().replace(/[\s\-–—]+/g, ' ').trim();
async function keyOf(password: string, salt: Uint8Array<ArrayBuffer>) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(plain(password)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function seal(text: string, password: string): Promise<Sealed> {
  if (!plain(password)) throw new Error('порожній пароль');
  const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n)), salt = rnd(16), iv = rnd(12);
  const packed = await through(new TextEncoder().encode(text), new CompressionStream('gzip'));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(password, salt), packed);
  return { id: [...rnd(6)].map((b) => b.toString(16).padStart(2, '0')).join(''), salt: to64(salt), iv: to64(iv), data: to64(new Uint8Array(data)) };
}
/** null — пароль не той. Інша помилка — браузер не вміє або файл пошкоджено. */
export async function unseal(s: Sealed, password: string): Promise<string | null> {
  const key = await keyOf(password, from64(s.salt)), data = from64(s.data);
  let packed: ArrayBuffer;
  try { packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: from64(s.iv) }, key, data); } catch { return null; }
  return new TextDecoder().decode(await through(new Uint8Array(packed), new DecompressionStream('gzip')));
}

const box = () => (typeof document === 'undefined' ? null : document.getElementById('sealed'));
/** Замок сторінки, якщо дерево запечатане в ній. Сам вміст великий, його читаємо лише під час входу. */
export function lockOf(): Lock | null {
  const d = box()?.dataset;
  return d?.id && d.salt && d.iv ? { id: d.id, salt: d.salt, iv: d.iv } : null;
}
export const open = (lock: Lock, password: string) => unseal({ ...lock, data: box()?.textContent ?? '' }, password);
export const embed = (html: string, s: Sealed) => html.replace('</body>', () => `<script type="text/plain" id="sealed" data-id="${s.id}" data-salt="${s.salt}" data-iv="${s.iv}">${s.data}</script></body>`);
