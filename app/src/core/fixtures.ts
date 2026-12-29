import { parseDate } from './dates';
import type { Claim, ClaimKind, Id, Name, ParentLink, Sex, Status, Tree } from './types';

/** Лише для автотестів: важка родина, випадкові зміни й великі дерева. */

export const emptyTree = (me: Id): Tree => ({
  schemaVersion: 1, id: 'test-tree', title: 'Перевірка', me,
  persons: {}, unions: {}, links: {}, claims: {}, materials: {}, citations: {}, proposals: {},
});

interface Who { birth?: string; death?: string; living?: boolean; status?: Status; maiden?: string }

/** Короткий запис дерева: людина, сім'я з дітьми, окремий факт. */
export function build(me: Id) {
  const tree = emptyTree(me);
  const fact = (subject: Id, kind: ClaimKind, value: Partial<Claim>, id = `${subject}-${kind}`) => {
    tree.claims[id] = { id, subject, kind, status: 'family', preferred: true, ...value };
  };
  const person = (id: Id, sex: Sex, name: string | Name = id, w: Who = {}) => {
    tree.persons[id] = w.living === undefined ? { id, sex } : { id, sex, living: w.living };
    const [surname, given, patronymic] = typeof name === 'string' ? name.split(' ') : [];
    const n: Name = typeof name === 'string' ? { ...(given ? { surname, given } : { given: surname }), ...(patronymic ? { patronymic } : {}) } : name;
    const status = w.status ?? 'family';
    fact(id, 'name', { name: n, status });
    if (w.maiden) fact(id, 'maiden', { name: { surname: w.maiden }, status });
    if (w.birth) fact(id, 'birth', { date: parseDate(w.birth)!, status });
    if (w.death) fact(id, 'death', { date: parseDate(w.death)!, status });
    return id;
  };
  const link = (child: Id, parent: Id | null, union: Id, type: ParentLink['type'] = 'birth', status: Status = 'family') => {
    const id = `${union}-${child}-${parent ?? 'none'}`;
    tree.links[id] = { id, child, parent, union, type, status };
  };
  const family = (id: Id, partners: Id[], kids: Id[] = [], marriage?: string, type: ParentLink['type'] = 'birth') => {
    tree.unions[id] = { id, partners, status: 'family' };
    if (marriage) fact(id, 'marriage', { date: parseDate(marriage)! });
    for (const k of kids) if (partners.length) for (const p of partners) link(k, p, id, type); else link(k, null, id, type);
  };
  return { tree, person, fact, link, family };
}

/** Кожен рядок таблиці «Складні родини» з EXPERIENCE.md в одному дереві. */
export function stressFamily(): Tree {
  const { tree, person, fact, link, family } = build('me');
  person('me', 'f', 'Кринична Олена Іванівна', { birth: '12.05.1990', living: true });
  person('tato', 'm', 'Криничний Іван Петрович', { birth: '1960' });
  person('mama', 'f', 'Кринична Марія Василівна', { birth: '1962', maiden: 'Коваль' });
  person('brat', 'm', 'Криничний Андрій Іванович', { birth: '1987' });
  person('sestra', 'f', 'Кринична Ірина Іванівна', { birth: '1992' });
  family('u-batky', ['tato', 'mama'], ['me', 'brat', 'sestra'], '1985');

  // Три шлюби: один раніше, один без дати
  person('persha', 'f', 'Швець Ніна', { birth: '1959' });
  person('po-tatu', 'm', 'Криничний Олег Іванович', { birth: '1981' });
  person('tretia', 'f', 'Гай Лідія');
  person('po-tatu-2', 'f', 'Кринична Юлія Іванівна');
  family('u-tato-3', ['tato', 'tretia'], ['po-tatu-2']);
  family('u-tato-1', ['persha', 'tato'], ['po-tatu'], '1980');

  // Зведена сестра з боку мами, її дитина — стать невідома
  person('mamyn-pershyi', 'm', 'Лис Степан', { birth: '1955' });
  person('po-mami', 'f', 'Лис Катерина Степанівна', { birth: '1983' });
  person('nevidomo', 'u', 'Женя', { birth: '2010' });
  family('u-mama-1', ['mamyn-pershyi', 'mama'], ['po-mami'], '1982');
  family('u-po-mami', ['po-mami'], ['nevidomo']);

  // Пара однієї статі з рідною для однієї з них дитиною
  person('partnerka', 'f', 'Орел Софія', { birth: '1991' });
  person('partnerky-tato', 'm', 'Орел Микола', { birth: '1965' });
  person('dytyna', 'm', 'Орел Марко', { birth: '2020', living: true });
  tree.unions['u-sestry'] = { id: 'u-sestry', partners: ['sestra', 'partnerka'], status: 'family' };
  link('dytyna', 'sestra', 'u-sestry'); link('dytyna', 'partnerka', 'u-sestry', 'adopted');
  family('u-orel', ['partnerky-tato'], ['partnerka']);

  // Мій шлюб, у чоловіка є дитина від попереднього
  person('cholovik', 'm', 'Бондар Павло', { birth: '1988', living: true });
  person('syn', 'm', 'Бондар Іван Павлович', { birth: '2015', living: true });
  person('pasynok', 'm', 'Бондар Ілля Павлович', { birth: '2011' });
  person('kolyshnia', 'f', 'Бондар Анна');
  family('u-mii', ['cholovik', 'me'], ['syn'], '2014');
  family('u-cholovika', ['cholovik', 'kolyshnia'], ['pasynok'], '2010');

  // Відомий лише один із батьків; батько-«кандидат» відхилений
  person('baba', 'f', 'Кринична Ганна', { birth: '1935', death: '2001' });
  person('ne-toi', 'm', 'Криничний Хтось', { birth: '1930' });
  person('diadko', 'm', 'Криничний Петро Петрович', { birth: '1955' });
  family('u-baba', ['baba'], ['tato', 'diadko']);
  tree.unions['u-ne-toi'] = { id: 'u-ne-toi', partners: ['ne-toi'], status: 'rejected' };
  link('tato', 'ne-toi', 'u-ne-toi', 'birth', 'rejected');

  // Прізвище змінювалося; дружина з дуже довгим подвійним ім'ям; тринадцятеро дітей
  fact('diadko', 'variant', { name: { surname: 'Криниця', given: 'Петро' } });
  person('tittka', 'f', { surname: 'Нечуй-Левицька-Квітка-Основ’яненко', given: 'Олександра-Анастасія Єлизавета', patronymic: 'Костянтинівна' }, { birth: '1957' });
  const many = Array.from({ length: 13 }, (_, i) => person(`d${String(i + 1).padStart(2, '0')}`, i % 2 ? 'm' : 'f', `Криничн${i % 2 ? 'ий' : 'а'} Дитина${i + 1}`, { birth: String(1976 + i) }));
  family('u-diadko', ['diadko', 'tittka'], many, '1975');

  // Мамині батьки — двоюрідні: їхні спільні предки стоять на схемі двічі
  person('did', 'm', 'Коваль Василь Гнатович', { birth: '1930', death: '1999' });
  person('baba2', 'f', 'Коваль Ольга', { birth: '1933', death: '2010', maiden: 'Мороз' });
  family('u-did', ['did', 'baba2'], ['mama'], '1955');
  person('pradid', 'm', 'Коваль Гнат', { death: '1960' });
  person('prababa', 'f', 'Коваль Уляна', { birth: '1908' });
  // Двоє дітей з тим самим іменем: перша померла немовлям
  person('mariia-1', 'f', 'Коваль Марія Гнатівна', { birth: '1927', death: '1927' });
  person('mariia-2', 'f', 'Коваль Марія Гнатівна', { birth: '1929' });
  family('u-pradid', ['pradid', 'prababa'], ['did', 'mariia-1', 'mariia-2'], '1926');
  person('pradid2', 'u', 'Мороз Саша', { birth: '1905' });
  person('prababa2', 'f', 'Мороз Параска', { birth: '1910', maiden: 'Коваль' });
  family('u-pradid2', ['pradid2', 'prababa2'], ['baba2']);
  person('korin', 'm', 'Коваль Лука', { birth: 'бл. 1860', death: 'до 1914' });
  person('bezimenna', 'f', {});
  family('u-korin', ['korin', 'bezimenna'], ['pradid', 'prababa2']);

  // Дві пари батьків: рідні й прийомні
  person('ridna', 'f', 'Гнатюк Одарка', { birth: '1885' });
  person('ridnyi', 'm', 'Гнатюк Сидір', { birth: '1880' });
  person('pryimak', 'm', 'Вовк Тихін', { birth: '1870' });
  person('pryimachka', 'f', 'Вовк Явдоха', { birth: '1875' });
  family('u-pryiomni', ['pryimak', 'pryimachka'], ['prababa'], undefined, 'adopted');
  family('u-ridni', ['ridnyi', 'ridna'], ['prababa']);

  // Дати суперечать; у записі — старий стиль (до 1918)
  fact('pradid', 'birth', { date: { text: 'бл. 1905', from: '1900-01-01', to: '1910-12-31' }, origin: 'розповіла баба' });
  fact('pradid', 'birth', { date: { ...parseDate('15.03.1903')!, calendar: 'julian' }, place: 'Ясенова Гора', status: 'confirmed', preferred: false }, 'pradid-birth-2');
  tree.materials.metryka = { id: 'metryka', type: 'birth', title: 'Метрика 1903', year: 1903, checked: true, people: ['pradid', 'korin'], file: { kind: 'stored', key: 'foto-metryky' } };
  tree.citations['c-metryka'] = { id: 'c-metryka', claim: 'pradid-birth-2', material: 'metryka', quote: 'Марта 15, Игнатій' };
  tree.proposals.znakhidka = {
    id: 'znakhidka', title: 'Сповіщення', why: 'Збігається село', material: 'metryka',
    items: [
      { id: 'z-death', person: 'pradid', kind: 'death', date: parseDate('1961')!, quote: 'умер 1961', sure: 'low', seen: '1960', state: 'pending' },
      { id: 'z-variant', person: 'korin', kind: 'variant', name: { surname: 'Ковальовъ', given: 'Лука' }, quote: 'Лука Ковальовъ', sure: 'high', state: 'pending' },
    ],
  };

  person('chuzha', 'f', 'Самотня Віра');
  return tree;
}

/** Велике дерево: у кожного предка двоє батьків і троє дітей побічної лінії з родинами. Однакове щоразу. */
export function syntheticTree(n: number): Tree {
  const { tree, person, family } = build('p0');
  let made = 0;
  const add = (sex: Sex, year: number) => person(`p${made++}`, sex, `Рід${made % 40} Імʼя${made % 25} Батькович`, { birth: String(year) });
  const queue: [Id, number][] = [[add('f', 1990), 1990]];
  for (let q = 0; made < n; q++) {
    const [child, year] = queue[q]!, kids: Id[] = [];
    const father = add('m', year - 28), mother = made < n ? add('f', year - 25) : undefined;
    for (let s = 1; s <= 3 && made < n; s++) {
      const sib = add(s % 2 ? 'm' : 'f', year + s * 2);
      kids.push(sib);
      if (made >= n) break;
      const mate = add(s % 2 ? 'f' : 'm', year + s), small: Id[] = [];
      while (small.length < 2 && made < n) small.push(add(small.length ? 'm' : 'f', year + 25 + small.length));
      family(`u${made}-${sib}`, [sib, mate], small, String(year + 24));
    }
    family(`u-${child}`, mother ? [father, mother] : [father], [child, ...kids], String(year - 3));
    queue.push([father, year - 28]);
    if (mother) queue.push([mother, year - 25]);
  }
  return tree;
}

/** Повторювані «випадкові» числа. */
export function dice(seed: number) {
  const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  return { next, int: (n: number) => Math.floor(next() * n), pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]! };
}

/** Той самий вміст, але записи лежать у зворотному порядку. */
export function shuffled(tree: Tree): Tree {
  const out = structuredClone(tree) as Tree;
  for (const [k, v] of Object.entries(out)) if (v && typeof v === 'object') (out as Record<string, unknown>)[k] = Object.fromEntries(Object.entries(v).reverse());
  return out;
}
/** Заморожує дерево: жодна операція не має права змінити його на місці. */
export function frozen<T>(x: T): T {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(frozen); }
  return x;
}
