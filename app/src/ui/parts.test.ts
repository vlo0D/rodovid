import { describe, expect, it } from 'vitest';

/*
 * AD-20: вигляд має лише набір parts.tsx, екрани з нього складаються. Без цієї перевірки кожен новий екран знову мав би свою кнопку.
 * Дерево — виняток: картки, лінії й кружечки предків малюють самі себе.
 */
const files = import.meta.glob<string>(['./*.tsx', './style.css'], { query: '?raw', import: 'default', eager: true });
const OWN = ['parts.tsx', 'Board.tsx', 'Card.tsx', 'Family.tsx', 'Scheme.tsx', 'Steps.tsx'].map((f) => `./${f}`);
const screens = Object.keys(files).filter((f) => f.endsWith('.tsx') && !OWN.includes(f));
/** Не кнопки на вигляд: вкладки, розділи, шлях до людини, назва дерева, зображення й тло під панеллю. */
const PLAIN = /role="tab"|aria-current=|className=(?:"(?:brand|shade|crop|tile)"|\{`shot)|goTo\(x\)/;

describe('набір компонентів', () => {
  it.each(screens)('%s складено лише з набору', (f) => {
    const code = files[f]!;
    expect(code.match(/<(?:input|select|textarea|dialog|details|label|fieldset)\b/g) ?? [], 'поле чи вікно повз набір').toEqual([]);
    expect(code.split(/(?=<button\b)/).slice(1).map((x) => x.slice(0, 260)).filter((x) => !PLAIN.test(x)), 'кнопка повз набір').toEqual([]);
    expect(code.match(/className="(?:btn|lnk|ic|tool|seg|note|warn|mu|acts|lst|rw|f)\b[^"]*"/g) ?? [], 'клас набору в екрані').toEqual([]);
  });

  it('стилі: одне заокруглення й три розміри тексту поза деревом', () => {
    const css = files['./style.css']!;
    // 99px — позначка з числом, 14px — кружечок предків, 6px — підпис покоління, 0 — край екрана
    expect([...new Set([...css.matchAll(/border-radius:([^;}]+)/g)].map((m) => m[1]))].sort()).toEqual(['0', '14px', '6px', '99px', 'var(--r)', 'var(--r) var(--r) 0 0']);
    const set = css.slice(css.indexOf('/* набір: дії */'), css.indexOf('/* початок */'));
    expect([...new Set([...set.matchAll(/font-size:([^;}]+)/g)].map((m) => m[1]))].sort()).toEqual(['.8125rem', '0', '1rem', 'max(1rem,16px)', 'var(--s)']);
  });
});
