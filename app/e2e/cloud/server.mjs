// Місцевий двійник Supabase для тестів: справжня база (base.mjs), а довкола — рівно ті адреси, якими ходить сайт.
//   node e2e/cloud/server.mjs [порт]
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { as, byGoogle, byPassword, call, openBase } from './base.mjs';

const PORT = +(process.argv[2] ?? 5193), db = await openBase();

const tokens = new Map(), codes = new Map(), bytes = new Map();
const session = (u) => {
  const access = [{ alg: 'none' }, { sub: u.id, exp: Math.floor(Date.now() / 1000) + 3600 }, { n: randomUUID() }].map((x) => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.'), refresh = randomUUID();
  tokens.set(access, u.id); tokens.set(refresh, u.id);
  return { access_token: access, refresh_token: refresh, token_type: 'bearer', expires_in: 3600, user: { id: u.id, email: u.email, user_metadata: u.raw_user_meta_data, app_metadata: {}, aud: 'authenticated', created_at: new Date().toISOString() } };
};

createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks), url = new URL(req.url, 'http://x'), p = decodeURIComponent(url.pathname);
  const send = (status, body, type = 'application/json') => { res.writeHead(status, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info, x-supabase-api-version, x-upsert, cache-control, prefer, content-profile, accept-profile', 'access-control-allow-methods': '*', 'content-type': type }); res.end(body === undefined ? '' : Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  if (req.method === 'OPTIONS') return send(200);
  const uid = tokens.get((req.headers.authorization ?? '').replace(/^Bearer /, '')), json = () => JSON.parse(raw.toString() || '{}');
  try {
    if (p === '/health') return send(200, { ok: true });
    if (p === '/auth/v1/settings') return send(200, { external: { email: true, google: true } });
    // Замість сторінки Google: одразу назад із кодом, як робить Supabase після згоди. as — під якою поштою ввійшли
    if (p === '/auth/v1/authorize') {
      const u = await byGoogle(db, 'Тато з Google', url.searchParams.get('as') ?? undefined);
      const code = randomUUID(), back = new URL(url.searchParams.get('redirect_to'));
      codes.set(code, { u, challenge: url.searchParams.get('code_challenge') });
      back.searchParams.set('code', code);
      res.writeHead(302, { location: back.href });
      return res.end();
    }
    if (p === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
      const b = json(), c = codes.get(b.auth_code);
      codes.delete(b.auth_code);
      return c && createHash('sha256').update(b.code_verifier).digest('base64url') === c.challenge ? send(200, session(c.u)) : send(400, { code: 400, error_code: 'bad_code_verifier', msg: 'no' });
    }
    if (p === '/auth/v1/signup') {
      const { email, password, data } = json();
      if ((await db.query('select 1 from auth.users where email = $1', [email])).rows.length) return send(422, { code: 422, error_code: 'user_already_exists', msg: 'exists' });
      return send(200, session(await byPassword(db, data?.name, email, password)));
    }
    if (p === '/auth/v1/token') {
      const b = json(), u = url.searchParams.get('grant_type') === 'password'
        ? (await db.query('select * from auth.users where email = $1 and encrypted_password = $2', [b.email, b.password])).rows[0]
        : (await db.query('select * from auth.users where id = $1', [tokens.get(b.refresh_token) ?? null])).rows[0];
      return u ? send(200, session(u)) : send(400, { code: 400, error_code: 'invalid_credentials', msg: 'no' });
    }
    if (p === '/auth/v1/logout') return send(204);
    const fn = /^\/rest\/v1\/rpc\/(\w+)$/.exec(p)?.[1];
    if (fn) {
      return send(200, await call(db, uid, fn, json()));
    }
    const file = /^\/storage\/v1\/object\/scans(?:\/(.+))?$/.exec(p);
    if (file) {
      const name = file[1];
      if (req.method === 'GET') {
        const ok = await as(db, uid, (tx) => tx.query(`select 1 from storage.objects where bucket_id = 'scans' and name = $1`, [name]));
        return ok.rows.length ? send(200, bytes.get(name).b, bytes.get(name).type) : send(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      }
      if (req.method === 'DELETE') {
        const gone = await as(db, uid, (tx) => tx.query(`delete from storage.objects where bucket_id = 'scans' and name = any($1) returning name`, [json().prefixes]));
        return send(200, gone.rows);
      }
      const form = await new Response(raw, { headers: { 'content-type': req.headers['content-type'] } }).formData(), f = [...form.values()].find((x) => typeof x !== 'string');
      const { file_size_limit: most, allowed_mime_types: kinds } = (await db.query(`select * from storage.buckets where id = 'scans'`)).rows[0];
      if (!kinds.includes(f.type)) return send(400, { statusCode: '415', error: 'invalid_mime_type', message: `mime type ${f.type} is not supported` });
      if (f.size > Number(most)) return send(400, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' });
      await as(db, uid, (tx) => tx.query(`insert into storage.objects values ('scans', $1) on conflict (bucket_id, name) do update set name = excluded.name`, [name]));
      bytes.set(name, { b: Buffer.from(await f.arrayBuffer()), type: f.type });
      return send(200, { Id: randomUUID(), Key: `scans/${name}` });
    }
    send(404, { message: p });
  } catch (e) { send(e.code === '42501' ? 403 : 400, { code: e.code ?? 'x', message: e.message, statusCode: '403', error: e.message }); }
}).listen(PORT, '127.0.0.1', () => console.log(`двійник Supabase: http://127.0.0.1:${PORT}`));
