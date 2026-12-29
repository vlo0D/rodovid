import type { Name, Tree } from '../core/types';

const TWO: Record<string, [string, string]> = { є: ['ye', 'ie'], ї: ['yi', 'i'], й: ['y', 'i'], ю: ['yu', 'iu'], я: ['ya', 'ia'] };
const ONE: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'y', і: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', '’': '',
};
/** Українські імена латинкою, як у паспорті (постанова КМУ № 55, 2010). */
export function latin(s: string): string {
  return s.replace(/зг/g, 'zgh').replace(/Зг/g, 'Zgh').replace(/[А-Яа-яЄєІіЇїҐґ’]/g, (c, at: number, all: string) => {
    const low = c.toLowerCase(), first = at === 0 || /[^\p{L}’]/u.test(all[at - 1]!), r = TWO[low]?.[first ? 0 : 1] ?? ONE[low] ?? c;
    return c === low ? r : r.charAt(0).toUpperCase() + r.slice(1);
  });
}

const TEXT: Record<string, string> = {
  'Родина Олени': 'Olena’s family',
  'розповіла бабуся Ганна': 'told by Grandma Hanna', 'розповіла мама': 'told by Mum', 'розповів тато': 'told by Dad', 'розповіла тітка Оксана': 'told by Aunt Oksana', 'знаю сама': 'I know this myself',
  'знайшли у списку мешканців Тихої Криниці': 'found in a list of Tykha Krynytsia residents', 'ім’я — з по батькові Івана, роки — за віком дітей': 'name from Ivan’s patronymic, years from the children’s ages',
  'біля села Білий Плес': 'near the village of Bilyi Ples',
  'Після весілля лишила своє прізвище.': 'Kept her own surname after the wedding.',
  'Виріс у Тихій Криниці, до міста переїхав після школи.': 'Grew up in Tykha Krynytsia and moved to the city after school.',
  'Працював трактористом. Тримав пасіку на дванадцять вуликів.': 'Worked as a tractor driver. Kept twelve beehives.',
  'Розповідала Олені про родину. Більшість імен у цьому дереві — з її слів.': 'Told Olena about the family. Most names on this tree come from her.',
  'Сестра діда Петра. Вийшла заміж і виїхала, нового прізвища не знаємо.': 'Grandpa Petro’s sister. She married and moved away; we do not know her new surname.',
  'Був одружений двічі. Після розлучення переїхав до Кам’яного Плеса.': 'Married twice. Moved to Kamianyi Ples after the divorce.',
  'Вчила дітей у початковій школі.': 'Taught at a primary school.',
  'Друга дружина діда Василя.': 'Grandpa Vasyl’s second wife.',
  'Рядовий': 'Private',
  'Року народження в родині напевно не знали.': 'The family did not know his year of birth for certain.',
  'Після війни сама ростила двох дітей.': 'Raised two children alone after the war.',
  'Село, прізвище й по батькові збігаються. Чи це сестра Івана, ще треба перевірити.': 'The village, surname and patronymic match. Whether she is Ivan’s sister still has to be checked.',
  'Молодший брат Івана. Ще до війни виїхав на заробітки.': 'Ivan’s younger brother. Left to find work before the war.',
  'Бабуся Ганна казала просто «баба Мотря». По батькові не знаємо.': 'Grandma Hanna simply called her “Baba Motria”. We do not know her patronymic.',
  'Бондар. Ім’я матері Ганни в родині не збереглося.': 'A cooper. The name of Hanna’s mother has been lost.',
  'Тітка Оксана не певна: можливо, Тетяною звали не бабусю, а її сестру.': 'Aunt Oksana is not sure: Tetiana may have been the name of her grandmother’s sister.',
};
const RECORDS: Record<string, [title: string, text: string]> = {
  'metryka-1908': ['Ivan’s birth record', 'Ioann was born in Tykha Krynytsia on 24 September 1908 (Old Style) and baptised on 26 September. Father: Hryhorii Hancharenko, a peasant; mother: his wife Matrona Danylivna. Godparents: Petro Koval and Anna Bondar.'],
  'shliub-1930': ['Ivan and Paraska’s marriage record', 'Ivan Hryhorovych Honcharenko, 21, and Paraska Lukianivna Diachenko, 18, were married on 12 February 1930. Both lived in Tykha Krynytsia.'],
  'svidotstvo-1935': ['Petro’s birth certificate', 'Petro Ivanovych Honcharenko was born in Tykha Krynytsia on 3 May 1935. Father: Ivan Hryhorovych; mother: Paraska Lukianivna.'],
  'spovishchennia-1943': ['Notice of Ivan’s death in the war', 'Paraska Honcharenko is informed that her husband, Private Ivan Hryhorovych Honcharenko of Tykha Krynytsia, was killed on 17 October 1943. Buried near the village of Bilyi Ples.'],
  'hospodarska-1946': ['Page of a village household register', 'Household No. 58 in Tykha Krynytsia. Head of the household: Paraska Lukianivna Honcharenko, born 1911. With her: son Petro, 1935, and daughter Halyna, 1939.'],
  'foto-1958': ['Petro and Hanna’s wedding', 'Petro and Hanna by the house in Tykha Krynytsia. The caption below reads “Petro and Hanna. 12 October 1958”.'],
};

/** Той самий приклад для читача, який не знає української. Цитати й написання з документів не чіпаємо (INV-9). */
export function inEnglish(tree: Tree): Tree {
  const say = (s: string) => TEXT[s] ?? latin(s);
  const name = (n: Name): Name => Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v && latin(v)]));
  tree.title = say(tree.title);
  for (const c of Object.values(tree.claims)) {
    if (c.name) c.name = name(c.name);
    for (const k of ['place', 'text', 'origin'] as const) if (c[k]) c[k] = say(c[k]);
  }
  for (const m of Object.values(tree.materials)) [m.title, m.text] = RECORDS[m.id]!;
  for (const p of Object.values(tree.proposals)) {
    p.title = 'Birth record of Ivan Honcharenko, 1908';
    p.why = 'The village, the surname and the father’s name, Hryhorii, all match. The 1930 marriage record says Ivan was 21, so the year of birth fits too. The surname is spelled with an “a” here because the clerk wrote it by ear. Matrona is the church form of Motria, but the family does not remember Motria’s patronymic, so this part is less certain.';
    for (const i of p.items) if (i.place) i.place = say(i.place);
  }
  return tree;
}
