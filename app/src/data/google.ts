/** Повернення від Google: код приходить в адресі, а місце, звідки пішли, чекає у вкладці. main.tsx бере цей файл першим, ще до маршруту. */
const BACK = 'rodovid.back', web = typeof location !== 'undefined' && !!import.meta.env.VITE_SUPABASE_URL;
const q = new URLSearchParams(web ? location.search : '');
export const leave = () => { try { sessionStorage.setItem(BACK, location.hash); } catch { /* повернемося на початок */ } };
/** Вікно всередині месенджера: Google звідти не впускає (403 disallowed_useragent). Застосунок з екрана «Додому» на iPhone теж не пише Safari, але він не месенджер. */
export const inApp = (ua: string, home = false) => !home && (/; wv\)|FBAN|FBAV|Instagram|Telegram|Viber/.test(ua) || (/iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua)));
/** failed — не вийшло; коли людина сама передумала, мовчимо. */
export const came = q.has('code') || q.has('error') ? { code: q.get('code'), flow: q.get('sb_flow_id') ?? undefined, failed: q.has('error') && q.get('error') !== 'access_denied' } : null;
if (came) {
  let hash = '';
  try { hash = sessionStorage.getItem(BACK) ?? ''; sessionStorage.removeItem(BACK); } catch { /* сховища вкладки немає */ }
  history.replaceState(null, '', location.pathname + hash);
}
