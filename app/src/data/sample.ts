import { parseDate } from '../core/dates';
import type { Claim, ClaimKind, FuzzyDate, Id, Material, Name, Proposal, Sex, Status, Tree } from '../core/types';
import { inEnglish } from './sample-en';

/**
 * Приклад для показу. Родина, село Тиха Криниця, місто Заріченськ і всі документи вигадані (INV-10).
 * Факт «підтверджено» лише тоді, коли має цитату з матеріалу.
 */
export function sampleTree(lang: 'uk' | 'en' = 'uk'): Tree {
  const tree: Tree = {
    schemaVersion: 1, id: 'pryklad', title: 'Родина Олени', me: 'olena',
    persons: {}, unions: {}, links: {}, claims: {}, materials: {}, citations: {}, proposals: {},
  };

  // ---------- помічники ----------
  /** Матеріал і слова з нього. */
  type Proof = [material: Id, quote: string];
  type Proofs = Partial<Record<ClaimKind, Proof>>;

  const date = (text: string): FuzzyDate => {
    const d = parseDate(text);
    if (!d) throw new Error(`Порожня дата в прикладі: ${text}`);
    return d;
  };
  const claim = (
    subject: Id, kind: ClaimKind, value: Pick<Claim, 'name' | 'date' | 'place' | 'text'>,
    by: { status: Status; origin?: string; proof?: Proof },
  ) => {
    const id = `${subject}-${kind}`;
    const c: Claim = { id, subject, kind, ...value, status: by.proof ? 'confirmed' : by.status, preferred: true };
    if (by.origin && !by.proof) c.origin = by.origin;
    tree.claims[id] = c;
    if (by.proof) tree.citations[`${id}-doc`] = { id: `${id}-doc`, claim: id, material: by.proof[0], quote: by.proof[1] };
  };
  /** Дата й місце одним рядком: «03.05.1935, Тиха Криниця». */
  const event = (s: string): Pick<Claim, 'date' | 'place'> => {
    const [when = '', ...where] = s.split(', ');
    return where.length ? { date: date(when), place: where.join(', ') } : { date: date(when) };
  };

  interface Facts {
    maiden?: string;
    birth?: string;
    death?: string;
    service?: string;
    note?: string;
    living?: boolean;
    origin?: string;
    status?: Status;
    /** Статус самої дати народження, якщо вона менш певна за людину. */
    birthStatus?: Status;
    proof?: Proofs;
  }
  const person = (id: Id, sex: Sex, full: string, f: Facts = {}) => {
    const [surname, given, patronymic] = full.split(' ');
    const name: Name = { surname, given };
    if (patronymic) name.patronymic = patronymic;
    const living = f.death ? false : f.living;
    tree.persons[id] = living === undefined ? { id, sex } : { id, sex, living };
    const by = (kind: ClaimKind) => ({ status: f.status ?? 'family', origin: f.origin, proof: f.proof?.[kind] } as const);
    claim(id, 'name', { name }, by('name'));
    if (f.maiden) claim(id, 'maiden', { name: { surname: f.maiden } }, by('maiden'));
    if (f.birth) claim(id, 'birth', event(f.birth), { ...by('birth'), status: f.birthStatus ?? f.status ?? 'family' });
    if (f.death) claim(id, 'death', event(f.death), by('death'));
    if (f.service) claim(id, 'service', { text: f.service }, by('service'));
    if (f.note) claim(id, 'note', { text: f.note }, by('note'));
  };
  const family = (id: Id, partners: Id[], kids: Id[], o: { marriage?: string; origin?: string; proof?: Proof; status?: Partial<Record<Id, Status>> } = {}) => {
    tree.unions[id] = { id, partners, status: o.proof ? 'confirmed' : 'family' };
    if (o.marriage) claim(id, 'marriage', event(o.marriage), { status: 'family', origin: o.origin, proof: o.proof });
    for (const child of kids) for (const parent of partners) {
      const link = `${child}-${parent}`;
      tree.links[link] = { id: link, child, parent, union: id, type: 'birth', status: o.status?.[child] ?? o.status?.[parent] ?? 'family' };
    }
  };
  const material = (id: Id, m: Omit<Material, 'id' | 'file' | 'checked'> & { checked?: boolean }) => {
    tree.materials[id] = { id, checked: true, ...m, file: { kind: 'sample', name: id } };
  };

  const HANNA = 'розповіла бабуся Ганна';
  const MAMA = 'розповіла мама';
  const TATO = 'розповів тато';
  const OKSANA = 'розповіла тітка Оксана';

  // ---------- Олена та її родина ----------
  person('olena', 'f', 'Гончаренко Олена Андріївна', {
    living: true, birth: '14.03.1992, Заріченськ', origin: 'знаю сама', note: 'Після весілля лишила своє прізвище.',
  });
  person('maksym', 'm', 'Вербицький Максим Ігорович', { living: true, birth: '17.03.1990, Заріченськ', origin: 'знаю сама' });
  person('solomiia', 'f', 'Вербицька Соломія Максимівна', { living: true, birth: '02.07.2020, Заріченськ', origin: 'знаю сама' });
  person('taras', 'm', 'Гончаренко Тарас Андрійович', { living: true, birth: '21.11.1996, Заріченськ', origin: 'знаю сама' });

  person('andrii', 'm', 'Гончаренко Андрій Петрович', {
    living: true, birth: '08.05.1963, Тиха Криниця', origin: TATO, note: 'Виріс у Тихій Криниці, до міста переїхав після школи.',
  });
  person('iryna', 'f', 'Гончаренко Ірина Василівна', { living: true, maiden: 'Мельник', birth: '19.01.1966, Ясенова Гора', origin: MAMA });

  // ---------- батьки тата ----------
  person('petro', 'm', 'Гончаренко Петро Іванович', {
    birth: '03.05.1935, Тиха Криниця', death: '11.2004, Тиха Криниця', origin: TATO, note: 'Працював трактористом. Тримав пасіку на дванадцять вуликів.',
    proof: {
      name: ['svidotstvo-1935', 'Гончаренко Петро Іванович'],
      birth: ['svidotstvo-1935', 'народився 3 травня 1935 року, с. Тиха Криниця'],
    },
  });
  person('hanna', 'f', 'Гончаренко Ганна Семенівна', {
    maiden: 'Литвин', birth: '1938, Журавлина Балка', death: '02.2015, Тиха Криниця', origin: TATO,
    note: 'Розповідала Олені про родину. Більшість імен у цьому дереві — з її слів.',
  });
  person('halyna', 'f', 'Гончаренко Галина Іванівна', {
    birth: '1939, Тиха Криниця', origin: HANNA, note: 'Сестра діда Петра. Вийшла заміж і виїхала, нового прізвища не знаємо.',
    proof: { name: ['hospodarska-1946', 'Гончаренко Галина Іванівна'], birth: ['hospodarska-1946', 'Гончаренко Галина Іванівна, дочка, 1939'] },
  });

  // ---------- батьки мами ----------
  person('vasyl', 'm', 'Мельник Василь Якович', {
    birth: '1931, Ясенова Гора', death: '1999, Кам’яний Плес', origin: MAMA, note: 'Був одружений двічі. Після розлучення переїхав до Кам’яного Плеса.',
  });
  person('mariia', 'f', 'Мельник Марія Федорівна', {
    maiden: 'Савчук', birth: '17.02.1934, Ясенова Гора', death: '2011, Заріченськ', origin: MAMA, note: 'Вчила дітей у початковій школі.',
  });
  person('nadiia', 'f', 'Мельник Надія', { maiden: 'Кравець', birth: 'бл. 1945', origin: OKSANA, note: 'Друга дружина діда Василя.' });
  person('oleh', 'm', 'Мельник Олег Васильович', { living: true, birth: '1973, Кам’яний Плес', origin: MAMA });
  person('svitlana', 'f', 'Мельник Світлана Василівна', { living: true, birth: '1976, Кам’яний Плес', origin: MAMA });

  person('oksana', 'f', 'Бойко Оксана Василівна', { living: true, maiden: 'Мельник', birth: '06.10.1961, Ясенова Гора', origin: OKSANA });
  person('roman', 'm', 'Бойко Роман', { living: true, birth: '1985', origin: OKSANA });
  person('yuliia', 'f', 'Бойко Юлія', { living: true, birth: '1989', origin: OKSANA });

  // ---------- прадіди тата ----------
  // Ім'я ще «зі слів родини»: його підтвердить знахідка
  person('ivan', 'm', 'Гончаренко Іван Григорович', {
    birth: 'бл. 1910', death: '17.10.1943, біля села Білий Плес', service: 'Рядовий', origin: HANNA,
    note: 'Року народження в родині напевно не знали.',
    proof: {
      death: ['spovishchennia-1943', 'загинув 17 жовтня 1943 року … біля с. Білий Плес'],
      service: ['spovishchennia-1943', 'чоловік, рядовий'],
    },
  });
  person('paraska', 'f', 'Гончаренко Параска Лук’янівна', {
    maiden: 'Дяченко', birth: '1911, Тиха Криниця', death: '1978, Тиха Криниця', origin: HANNA, note: 'Після війни сама ростила двох дітей.',
    proof: {
      name: ['shliub-1930', 'Параска Лук’янівна'], maiden: ['shliub-1930', 'Прізвище до шлюбу: Дяченко'],
      birth: ['hospodarska-1946', 'Гончаренко Параска Лук’янівна, 1911'],
    },
  });
  person('marfa', 'f', 'Гончаренко Марфа Григорівна', {
    living: false, birth: '1905', status: 'candidate', origin: 'знайшли у списку мешканців Тихої Криниці',
    note: 'Село, прізвище й по батькові збігаються. Чи це сестра Івана, ще треба перевірити.',
  });
  person('stepan', 'm', 'Гончаренко Степан Григорович', { living: false, birth: 'бл. 1914', origin: HANNA, note: 'Молодший брат Івана. Ще до війни виїхав на заробітки.' });
  person('hryhorii', 'm', 'Гончаренко Григорій', { living: false, birth: 'бл. 1880', birthStatus: 'hypothesis', origin: 'ім’я — з по батькові Івана, роки — за віком дітей' });
  person('motria', 'f', 'Гончаренко Мотря', { living: false, birth: 'бл. 1885', birthStatus: 'hypothesis', origin: HANNA, note: 'Бабуся Ганна казала просто «баба Мотря». По батькові не знаємо.' });

  person('semen', 'm', 'Литвин Семен', { birth: 'бл. 1908, Журавлина Балка', death: '1950-ті', origin: HANNA, note: 'Бондар. Ім’я матері Ганни в родині не збереглося.' });

  // ---------- прадіди мами ----------
  person('yakiv', 'm', 'Мельник Яків', { birth: '1904, Ясенова Гора', death: '1971', origin: OKSANA });
  person('uliana', 'f', 'Мельник Уляна', { living: false, birth: 'бл. 1908', origin: OKSANA });
  person('fedir', 'm', 'Савчук Федір', { birth: '1900–1910', death: 'після 1945', origin: MAMA });
  person('tetiana', 'f', 'Савчук Тетяна', { living: false, status: 'hypothesis', origin: OKSANA, note: 'Тітка Оксана не певна: можливо, Тетяною звали не бабусю, а її сестру.' });

  // ---------- родини ----------
  family('rodyna-oleny', ['maksym', 'olena'], ['solomiia'], { marriage: '19.08.2017, Заріченськ', origin: 'знаю сама' });
  family('rodyna-andriia', ['andrii', 'iryna'], ['olena', 'taras'], { marriage: '1989, Заріченськ', origin: MAMA });
  family('rodyna-petra', ['petro', 'hanna'], ['andrii'], { marriage: '12.10.1958, Тиха Криниця', proof: ['foto-1958', 'Петро і Ганна. 12 жовтня 1958'] });
  family('vasyl-i-mariia', ['vasyl', 'mariia'], ['oksana', 'iryna'], { marriage: '1960, Ясенова Гора', origin: MAMA });
  family('vasyl-i-nadiia', ['vasyl', 'nadiia'], ['oleh', 'svitlana'], { marriage: '1972, Кам’яний Плес', origin: OKSANA });
  family('rodyna-oksany', ['oksana'], ['roman', 'yuliia']);
  family('rodyna-ivana', ['ivan', 'paraska'], ['petro', 'halyna'], {
    marriage: '12.02.1930, Тиха Криниця', proof: ['shliub-1930', '12 лютого 1930 року'], status: { petro: 'confirmed' },
  });
  family('rodyna-semena', ['semen'], ['hanna']);
  family('rodyna-yakova', ['yakiv', 'uliana'], ['vasyl']);
  family('rodyna-fedora', ['fedir', 'tetiana'], ['mariia'], { status: { tetiana: 'hypothesis' } });
  family('rodyna-hryhoriia', ['hryhorii', 'motria'], ['marfa', 'ivan', 'stepan'], { status: { marfa: 'candidate' } });

  // ---------- матеріали ----------
  // Людей тут ще немає: запис стане Івановим, коли Олена прийме знахідку
  material('metryka-1908', {
    type: 'birth', title: 'Запис про народження Івана', year: 1908, checked: false, people: [],
    text: '24 вересня 1908 року за старим календарем у Тихій Криниці народився Іоанн, 26 вересня його охрестили. '
      + 'Батько — селянин Григорій Ганчаренко, мати — його дружина Матрона Данилівна. Хрещені — Петро Коваль і Анна Бондар.',
  });
  material('shliub-1930', {
    type: 'marriage', title: 'Запис про шлюб Івана й Параски', year: 1930, people: ['ivan', 'paraska'],
    text: '12 лютого 1930 року одружилися Іван Григорович Гончаренко, 21 рік, і Параска Лук’янівна Дяченко, 18 років. Обоє жили в Тихій Криниці.',
  });
  material('svidotstvo-1935', {
    type: 'birth', title: 'Свідоцтво про народження Петра', year: 1935, people: ['petro', 'ivan', 'paraska'],
    text: 'Петро Іванович Гончаренко народився 3 травня 1935 року в Тихій Криниці. Батько — Іван Григорович, мати — Параска Лук’янівна.',
  });
  material('spovishchennia-1943', {
    type: 'war', title: 'Сповіщення про загибель Івана', year: 1943, people: ['ivan', 'paraska'],
    text: 'Парасці Гончаренко повідомляють, що її чоловік, рядовий Іван Григорович Гончаренко з Тихої Криниці, загинув 17 жовтня 1943 року. Похований біля села Білий Плес.',
  });
  material('hospodarska-1946', {
    type: 'other', title: 'Сторінка погосподарської книги', year: 1946, people: ['paraska', 'petro', 'halyna'],
    text: 'Двір № 58 у Тихій Криниці. Голова двору — Параска Лук’янівна Гончаренко, 1911 року народження. З нею син Петро, 1935, і дочка Галина, 1939.',
  });
  material('foto-1958', {
    type: 'photo', title: 'Весілля Петра й Ганни', year: 1958, people: ['petro', 'hanna'],
    text: 'Петро і Ганна біля хати в Тихій Криниці. Унизу підпис: «Петро і Ганна. 12 жовтня 1958».',
  });

  // ---------- знахідка ----------
  // Рамки — у точках малюнка metryka-1908 (SAMPLE_SIZE у ui/SampleScan.tsx)
  const at = (x: number, y: number, w: number, h: number) => ({ x: x / 1240, y: y / 840, w: w / 1240, h: h / 840 });
  const find: Proposal = {
    id: 'znakhidka-ivan-1908', material: 'metryka-1908', title: 'Запис про народження Івана Гончаренка, 1908 рік',
    why: 'Збігаються село, прізвище та ім’я батька — Григорій. За записом про шлюб 1930 року Іванові був 21 рік, тож і рік народження підходить. '
      + 'Прізвище тут написане через «а»: писар записував на слух. Матрона — церковна форма імені Мотря, '
      + 'але по батькові Мотрі в родині не пам’ятають, тому тут певності менше.',
    items: [
      {
        id: 'ivan-birth-1908', person: 'ivan', kind: 'birth', sure: 'high', state: 'pending',
        date: { ...date('24.09.1908'), calendar: 'julian' }, place: 'Тиха Криниця', seen: 'бл. 1910',
        quote: 'Сентября 24, с. Тихая Криница', region: at(89, 400, 252, 94),
      },
      {
        id: 'ivan-variant-1908', person: 'ivan', kind: 'variant', sure: 'high', state: 'pending',
        name: { surname: 'Ганчаренко', given: 'Іоаннъ' },
        quote: 'Іоаннъ … Крестьянинъ Григорій Ганчаренко', region: at(485, 400, 470, 90),
      },
      {
        id: 'motria-variant-1908', person: 'motria', kind: 'variant', sure: 'low', state: 'pending',
        name: { given: 'Матрона', patronymic: 'Данилівна' },
        quote: 'законная жена его Матрона Даниловна', region: at(649, 489, 306, 87),
      },
    ],
  };
  tree.proposals[find.id] = find;
  return lang === 'en' ? inEnglish(tree) : tree;
}
