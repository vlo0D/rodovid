import { describe, expect, it } from 'vitest';
import { inApp } from './google';

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)', AND = 'Mozilla/5.0 (Linux; Android 16; Pixel 9';
describe('вікно всередині месенджера', () => {
  it.each([
    ['iPhone, вікно застосунку', `${IOS} Mobile/15E148`],
    ['Android, вікно застосунку', `${AND}; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36`],
    ['Facebook на iPhone', `${IOS} Mobile/15E148 Safari/604.1 [FBAN/FBIOS;FBAV/500.0]`],
    ['Telegram на Android', `${AND}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 Telegram-Android/12.0`],
  ])('%s: Google не впустить', (_, ua) => expect(inApp(ua)).toBe(true));
  it.each([
    ['Safari на iPhone', `${IOS} Version/26.0 Mobile/15E148 Safari/604.1`],
    ['Chrome на iPhone', `${IOS} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`],
    ['Chrome на Android', `${AND}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36`],
    ['Chrome на Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'],
    ['Firefox на Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:145.0) Gecko/20100101 Firefox/145.0'],
  ])('%s: звичайний браузер', (_, ua) => expect(inApp(ua)).toBe(false));
  it('сайт на екрані «Додому» — не месенджер', () => expect(inApp(`${IOS} Mobile/15E148`, true)).toBe(false));
});
