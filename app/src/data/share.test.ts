import { describe, expect, it } from 'vitest';
import { embed, plain, seal, unseal } from './share';

describe('запечатане дерево', () => {
  const text = JSON.stringify({ format: 'rodovid', tree: { title: 'Родина Їжаченків' }, files: { a: 'x'.repeat(5000) } });
  it('відкривається своїм паролем, хоч як його написав телефон', async () => {
    const s = await seal(text, 'вишня біля хати');
    expect(await unseal(s, 'вишня біля хати')).toBe(text);
    expect(await unseal(s, '  Вишня  Біля-хати ')).toBe(text);
  });
  it('не відкривається іншим паролем і не видає змісту', async () => {
    const s = await seal(text, 'вишня біля хати');
    expect(await unseal(s, 'вишня')).toBeNull();
    expect(await unseal(s, '')).toBeNull();
    expect(await unseal({ ...s, data: s.data.slice(4) }, 'вишня біля хати')).toBeNull();
    expect(atob(s.data)).not.toContain('rodovid');
  });
  it('щоразу запечатує інакше, а порожній пароль відхиляє', async () => {
    const [a, b] = await Promise.all([seal(text, 'п'), seal(text, 'п')]);
    expect(a!.id).not.toBe(b!.id); expect(a!.data).not.toBe(b!.data);
    await expect(seal(text, ' - ')).rejects.toThrow();
  });
  it('лягає в сторінку перед її кінцем', () => {
    const h = embed('<body><div id="root"></div></body>', { id: 'i', salt: 's$&', iv: 'v', data: 'd$1' });
    expect(h).toBe('<body><div id="root"></div><script type="text/plain" id="sealed" data-id="i" data-salt="s$&" data-iv="v">d$1</script></body>');
    expect(plain('А–Б')).toBe('а б');
  });
});
