import { useEffect, useRef } from 'react';

const NAME = /assets\/index-[\w-]+\.js/, TRIED = 'rodovid.tried';
/** Коротша перерва — людина ще за роботою: лише глянула в інше вікно. */
const AWAY = 10 * 60_000;
/** Версія, з якою відкрито сторінку. В одному файлі й під час розробки її немає: оновлювати нічого. */
const mine = () => NAME.exec(document.querySelector('script[src*="assets/index-"]')?.getAttribute('src') ?? '')?.[0];
async function newer(): Promise<string | undefined> {
  try {
    const r = await fetch(location.pathname, { cache: 'no-cache' }), v = r.ok ? NAME.exec(await r.text())?.[0] : undefined;
    return v === mine() ? undefined : v;
  } catch { return undefined; }
}
/** До кожної версії сторінка оновлюється лише раз: мережа може ще якийсь час віддавати стару. */
const once = (v: string) => { try { if (sessionStorage.getItem(TRIED) === v) return false; sessionStorage.setItem(TRIED, v); return true; } catch { return false; } };

/** Вкладку тримають відкритою днями. Людина повернулася після перерви й нічого не заповнює — мовчки беремо нову версію сайту. */
export function useNewer(free: boolean, renew: () => void) {
  const now = useRef({ free, renew });
  now.current = { free, renew };
  useEffect(() => {
    if (!mine()) return;
    let left = 0;
    const turn = async () => {
      if (document.visibilityState !== 'visible') { left = Date.now(); return; }
      const away = left > 0 && Date.now() - left >= AWAY;
      left = 0;
      if (!away || !now.current.free) return;
      const v = await newer();
      if (v && now.current.free && once(v)) now.current.renew();
    };
    document.addEventListener('visibilitychange', turn);
    return () => document.removeEventListener('visibilitychange', turn);
  }, []);
}
