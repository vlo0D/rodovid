import { Fragment, useId, type ReactNode } from 'react';
import { t } from '../i18n';

/** Мальовані «скани» прикладу. Жодного справжнього архіву, печатки чи герба: усе вигадане (INV-10). */
export const SAMPLE_SIZE: Record<string, { w: number; h: number }> = {
  'metryka-1908': { w: 1240, h: 840 },
  'shliub-1930': { w: 1100, h: 860 },
  'svidotstvo-1935': { w: 1040, h: 780 },
  'spovishchennia-1943': { w: 800, h: 1000 },
  'foto-1958': { w: 960, h: 780 },
  'hospodarska-1946': { w: 1240, h: 800 },
};

const HAND = "'Marck Script', 'Segoe Script', cursive";
const PRINT = "Georgia, 'Times New Roman', serif";
const TYPED = "'Courier New', Courier, monospace";
const PLAIN = "system-ui, -apple-system, 'Segoe UI', sans-serif";

type Region = { x: number; y: number; w: number; h: number };
interface Look { paper: string; ink: string; print: string; rule: string }

// ---------- спільні частини ----------
/** Рядок рукопису. Нахил трохи різний, але завжди той самий для того самого місця. */
function Hand({ x, y, size = 31, ink, anchor, children }: { x: number; y: number; size?: number; ink: string; anchor?: 'middle' | 'end'; children: string }) {
  const tilt = (((x * 7 + y * 13) % 11) / 11 - 0.5) * 1.1;
  return <text x={x} y={y} fontFamily={HAND} fontSize={size} fill={ink} textAnchor={anchor} transform={`rotate(${tilt.toFixed(2)} ${x} ${y})`}>{children}</text>;
}
function Print({ x, y, size = 20, fill, anchor = 'start', font = PRINT, weight, spacing, children }: {
  x: number; y: number; size?: number; fill: string; anchor?: 'start' | 'middle' | 'end'; font?: string; weight?: number; spacing?: number; children: string;
}) {
  return <text x={x} y={y} fontFamily={font} fontSize={size} fill={fill} textAnchor={anchor} fontWeight={weight} letterSpacing={spacing}>{children}</text>;
}
/** Папір: тон, потемнілі краї, кілька плям і ворсинок. */
function Paper({ id, w, h, look, children }: { id: string; w: number; h: number; look: Look; children?: ReactNode }) {
  return (
    <>
      <radialGradient id={`${id}-edge`} cx="50%" cy="48%" r="72%">
        <stop offset="62%" stopColor="#6b4a1e" stopOpacity="0" />
        <stop offset="100%" stopColor="#6b4a1e" stopOpacity="0.26" />
      </radialGradient>
      <radialGradient id={`${id}-stain`}>
        <stop offset="0%" stopColor="#8a6430" stopOpacity="0.05" />
        <stop offset="86%" stopColor="#8a6430" stopOpacity="0.1" />
        <stop offset="94%" stopColor="#8a6430" stopOpacity="0.17" />
        <stop offset="100%" stopColor="#8a6430" stopOpacity="0" />
      </radialGradient>
      <rect width={w} height={h} fill={look.paper} />
      <g fill={`url(#${id}-stain)`}>
        <ellipse cx={w * 0.94} cy={h * 0.13} rx={w * 0.075} ry={w * 0.068} />
        <ellipse cx={w * 0.04} cy={h * 0.9} rx={w * 0.1} ry={w * 0.075} />
      </g>
      <g fill="#8a6430">
        <circle cx={w * 0.17} cy={h * 0.925} r={w * 0.006} opacity="0.25" />
        <circle cx={w * 0.86} cy={h * 0.045} r={w * 0.004} opacity="0.3" />
        <circle cx={w * 0.58} cy={h * 0.965} r={w * 0.003} opacity="0.35" />
      </g>
      <path fill="none" stroke="#6b4a1e" strokeOpacity="0.16" strokeWidth="1.5"
        d={`M${w * 0.12} ${h * 0.04}q14 6 24 -2M${w * 0.44} ${h * 0.955}q18 -8 30 3M${w * 0.985} ${h * 0.5}q-9 12 -2 26M${w * 0.012} ${h * 0.3}q8 10 1 22`} />
      <rect width={w} height={h} fill={`url(#${id}-edge)`} />
      {children}
    </>
  );
}
const Notice = ({ w, y, size, fill = '#4a3a22' }: { w: number; y: number; size: number; fill?: string }) =>
  <Print x={w / 2} y={y} size={size} fill={fill} anchor="middle" font={PLAIN} weight={600}>{t.mats.sample}</Print>;

/** Кругла позначка замість печатки: сама каже, що це зразок. */
function Mark({ id, x, y, r, color }: { id: string; x: number; y: number; r: number; color: string }) {
  const k = r - 21;
  return (
    <g transform={`translate(${x} ${y}) rotate(-13)`} fill="none" stroke={color} opacity="0.62">
      <circle r={r} strokeWidth="3.5" />
      <circle r={r - 31} strokeWidth="1.5" />
      <path id={`${id}-ring`} d={`M${-k} 0a${k} ${k} 0 1 1 ${2 * k} 0a${k} ${k} 0 1 1 ${-2 * k} 0`} stroke="none" />
      <text fontFamily={PRINT} fontSize="17" fill={color} stroke="none"><textPath href={`#${id}-ring`} textLength={2 * Math.PI * k * 0.97} lengthAdjust="spacing">ВИГАДАНИЙ ДОКУМЕНТ · ДЛЯ ПОКАЗУ ·</textPath></text>
      <text y="7" fontFamily={PRINT} fontSize="21" fill={color} stroke="none" textAnchor="middle" letterSpacing="1">ЗРАЗОК</text>
    </g>
  );
}
const Signature = ({ x, y, ink, kind = 0 }: { x: number; y: number; ink: string; kind?: number }) => (
  <path transform={`translate(${x} ${y})`} fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" d={[
    'M0 0c6-24 18-30 16-12s-14 22-4 14 12-16 18-12-2 14 6 8 8-12 14-8 0 12 10 6 20-14 34-8 22 6 40-4',
    'M0-4c14-26 26-22 14-2s-14 12 2 0 16-10 14 0 8 4 14-4 10-2 10 4 16-2 24-6 24 2 44-10M12 10c30-6 60-8 92-4',
  ][kind]} />
);

// ---------- документи ----------
function Metryka({ id }: { id: string }) {
  const { w, h } = SAMPLE_SIZE['metryka-1908']!;
  const look: Look = { paper: '#eadfc4', ink: '#38261a', print: '#46382a', rule: '#7a6446' };
  const cols = [28, 84, 346, 480, 644, 960, 1212];
  const top = 118, head = 206, row = 188, step = 40;
  const heads = [['Счетъ'], ['Число рожденія', 'и селеніе'], ['Число', 'крещенія'], ['Имена', 'родившихся'], ['Званіе, имя, отчество', 'и фамилія родителей'], ['Имена и фамиліи', 'воспріемниковъ']];
  const rows = [
    ['31', ['Сентября 17,', 'с. Тихая Криница'], 'Сент. 19', 'Анна', ['Крестьянинъ', 'Тимофей Бондарь', 'и законная жена его', 'Евдокія Петровна'], ['Василій Гайдай', 'и Марія Коваль']],
    ['32', ['Сентября 24,', 'с. Тихая Криница'], 'Сент. 26', 'Іоаннъ', ['Крестьянинъ', 'Григорій Ганчаренко', 'и законная жена его', 'Матрона Даниловна'], ['Петръ Коваль', 'и Анна Бондарь']],
    ['33', ['Сентября 29,', 'с. Тихая Криница'], 'Октяб. 1', 'Михаилъ', ['Крестьянинъ', 'Василій Гайдай', 'и законная жена его', 'Ксенія Ивановна'], ['Никита Бондарь', 'и Ольга Гайдай']],
  ] as const;
  const end = head + row * 3;
  return (
    <Paper id={id} w={w} h={h} look={look}>
      <Print x={w / 2} y={58} size={34} fill={look.print} anchor="middle" spacing={2}>МЕТРИЧЕСКАЯ КНИГА НА 1908 ГОДЪ</Print>
      <Print x={w / 2} y={96} size={24} fill={look.print} anchor="middle">Часть первая, о родившихся</Print>
      <Hand x={1160} y={62} size={34} ink={look.ink}>41</Hand>
      <g fill="none" stroke={look.rule}>
        <path strokeWidth="2.5" d={`M28 ${top}H1212V${end}H28ZM28 ${head}H1212M28 ${head - 6}H1212`} />
        <path strokeWidth="1.5" d={cols.slice(1, -1).map((x) => `M${x} ${top}V${end}`).join('') + `M28 ${head + row}H1212M28 ${head + row * 2}H1212`} />
        <path strokeWidth="1" strokeOpacity="0.35" d={rows.map((_, r) => [0, 1, 2, 3].map((l) => `M84 ${head + r * row + 51 + l * step}H1212`).join('')).join('')} />
      </g>
      {heads.map((lines, i) => lines.map((t, l) => (
        <Print key={t} x={(cols[i]! + cols[i + 1]!) / 2} y={(lines.length === 1 ? 166 : 154) + l * 25} size={i ? 20 : 17} fill={look.print} anchor="middle">{t}</Print>
      )))}
      {rows.map(([n, born, baptized, name, parents, god], r) => {
        const y = (l: number) => head + r * row + 44 + l * step;
        return (
          <Fragment key={n}>
            <Hand x={56} y={y(0)} size={30} ink={look.ink} anchor="middle">{n}</Hand>
            {born.map((t, l) => <Hand key={t} x={96} y={y(l)} size={30} ink={look.ink}>{t}</Hand>)}
            <Hand x={358} y={y(0)} size={30} ink={look.ink}>{baptized}</Hand>
            <Hand x={494} y={y(0)} size={36} ink={look.ink}>{name}</Hand>
            {parents.map((t, l) => <Hand key={t} x={658} y={y(l)} size={31} ink={look.ink}>{t}</Hand>)}
            {god.map((t, l) => <Hand key={t} x={972} y={y(l)} size={29} ink={look.ink}>{t}</Hand>)}
          </Fragment>
        );
      })}
      <Notice w={w} y={818} size={36} />
    </Paper>
  );
}

function Shliub({ id }: { id: string }) {
  const { w, h } = SAMPLE_SIZE['shliub-1930']!;
  const look: Look = { paper: '#ece6d3', ink: '#3c2f63', print: '#3f3a32', rule: '#7d7461' };
  const rows = [
    ['Прізвище до шлюбу', 'Гончаренко', 'Дяченко'],
    ['Ім’я та по батькові', 'Іван Григорович', 'Параска Лук’янівна'],
    ['Скільки років', '21 рік', '18 років'],
    ['Де живе', 'с. Тиха Криниця', 'с. Тиха Криниця'],
    ['Чим займається', 'хлібороб', 'хліборобка'],
    ['Прізвище після шлюбу', 'Гончаренко', 'Гончаренко'],
  ] as const;
  const top = 138, head = 188, row = 72, end = head + row * rows.length;
  return (
    <Paper id={id} w={w} h={h} look={look}>
      <Print x={w / 2} y={62} size={34} fill={look.print} anchor="middle" weight={700} spacing={2}>КНИГА ЗАПИСІВ ПРО ШЛЮБ</Print>
      <Print x={w / 2} y={106} size={24} fill={look.print} anchor="middle">1930 рік · запис № 7</Print>
      <g fill="none" stroke={look.rule}>
        <path strokeWidth="2.5" d={`M34 ${top}H1066V${end}H34ZM34 ${head}H1066`} />
        <path strokeWidth="1.5" d={`M320 ${top}V${end}M693 ${top}V${end}` + rows.slice(1).map((_, i) => `M34 ${head + row * (i + 1)}H1066`).join('')} />
      </g>
      <Print x={506} y={172} size={24} fill={look.print} anchor="middle">Він</Print>
      <Print x={880} y={172} size={24} fill={look.print} anchor="middle">Вона</Print>
      {rows.map(([label, he, she], i) => {
        const y = head + row * i + 47;
        return (
          <Fragment key={label}>
            <Print x={48} y={y - 2} size={23} fill={look.print}>{label}</Print>
            <Hand x={342} y={y} size={38} ink={look.ink}>{he}</Hand>
            <Hand x={715} y={y} size={38} ink={look.ink}>{she}</Hand>
          </Fragment>
        );
      })}
      <Print x={48} y={680} size={23} fill={look.print}>Запис зроблено</Print>
      <Hand x={242} y={680} size={38} ink={look.ink}>12 лютого 1930 року</Hand>
      <Print x={48} y={744} size={23} fill={look.print}>Підписи</Print>
      <Signature x={242} y={744} ink={look.ink} />
      <Signature x={440} y={744} ink={look.ink} kind={1} />
      <path d="M234 692H640M234 758H640" stroke={look.rule} strokeWidth="1.5" strokeDasharray="2 5" />
      <Mark id={id} x={900} y={712} r={84} color="#5b4a86" />
      <Notice w={w} y={834} size={32} />
    </Paper>
  );
}

function Svidotstvo({ id }: { id: string }) {
  const { w, h } = SAMPLE_SIZE['svidotstvo-1935']!;
  const look: Look = { paper: '#e3e4cd', ink: '#1f3157', print: '#37423a', rule: '#6f7d66' };
  const lines = [
    ['Прізвище, ім’я, по батькові', 'Гончаренко Петро Іванович', 382],
    ['народився', '3 травня 1935 року', 204],
    ['Місце народження', 'с. Тиха Криниця', 292],
    ['Батько', 'Гончаренко Іван Григорович', 164],
    ['Мати', 'Гончаренко Параска Лук’янівна', 148],
    ['Записано в книзі', '6 травня 1935 року, № 12', 272],
  ] as const;
  const corners = [[44, 44], [w - 44, 44], [44, h - 82], [w - 44, h - 82]] as const;
  return (
    <Paper id={id} w={w} h={h} look={look}>
      <g fill="none" stroke={look.rule}>
        <rect x="30" y="30" width={w - 60} height={h - 98} strokeWidth="4" />
        <rect x="44" y="44" width={w - 88} height={h - 126} strokeWidth="1.5" />
        <rect x="37" y="37" width={w - 74} height={h - 112} strokeWidth="6" strokeDasharray="3 9" strokeOpacity="0.55" />
        {corners.map(([x, y]) => <path key={`${x}-${y}`} strokeWidth="2" fill={look.paper} d={`M${x} ${y - 20}L${x + 20} ${y}L${x} ${y + 20}L${x - 20} ${y}ZM${x} ${y - 10}L${x + 10} ${y}L${x} ${y + 10}L${x - 10} ${y}Z`} />)}
      </g>
      <Print x={w / 2} y={118} size={40} fill={look.print} anchor="middle" weight={700} spacing={3}>СВІДОЦТВО</Print>
      <Print x={w / 2} y={156} size={26} fill={look.print} anchor="middle" spacing={2}>ПРО НАРОДЖЕННЯ</Print>
      {lines.map(([label, value, x], i) => {
        const y = 232 + i * 68;
        const last = i > 3 ? 760 : w - 72;
        return (
          <Fragment key={label}>
            <Print x={72} y={y} size={23} fill={look.print}>{label}</Print>
            <path d={`M${x - 8} ${y + 10}H${last}`} stroke={look.rule} strokeWidth="1.5" strokeDasharray="2 5" />
            <Hand x={x + 6} y={y} size={38} ink={look.ink}>{value}</Hand>
          </Fragment>
        );
      })}
      <Print x={72} y={652} size={23} fill={look.print}>Підпис</Print>
      <Signature x={180} y={652} ink={look.ink} kind={1} />
      <Mark id={id} x={866} y={572} r={84} color="#3e5a94" />
      <Notice w={w} y={752} size={31} />
    </Paper>
  );
}

function Spovishchennia({ id }: { id: string }) {
  const { w, h } = SAMPLE_SIZE['spovishchennia-1943']!;
  const look: Look = { paper: '#ddd6c2', ink: '#27386b', print: '#3a3733', rule: '#8b8371' };
  const lines = [
    ['Кому', 'Гончаренко Парасці Лук’янівні', 130],
    ['Село', 'Тиха Криниця', 130],
    ['Сповіщаємо, що ваш', 'чоловік, рядовий', 330],
    ['', 'Гончаренко Іван Григорович', 60],
    ['родом із', 'с. Тиха Криниця,', 186],
    ['загинув', '17 жовтня 1943 року', 172],
    ['Похований', 'біля с. Білий Плес', 200],
  ] as const;
  return (
    <Paper id={id} w={w} h={h} look={look}>
      <path d={`M0 ${h / 2 - 6}H${w}M${w / 2} 0V${h}`} stroke="#6b5a3a" strokeOpacity="0.22" strokeWidth="3" />
      <path d={`M0 ${h / 2 - 3}H${w}M${w / 2 + 3} 0V${h}`} stroke="#fff" strokeOpacity="0.4" strokeWidth="2" />
      <Print x={w / 2} y={124} size={44} fill={look.print} anchor="middle" font={TYPED} weight={700} spacing={6}>СПОВІЩЕННЯ</Print>
      <path d="M200 146H600" stroke={look.print} strokeWidth="2" />
      {lines.map(([label, value, x], i) => {
        const y = 226 + i * 74;
        return (
          <Fragment key={value}>
            {label && <Print x={60} y={y} size={23} fill={look.print} font={TYPED}>{label}</Print>}
            <path d={`M${x} ${y + 11}H${w - 60}`} stroke={look.rule} strokeWidth="1.5" />
            <Hand x={x + 10} y={y} size={39} ink={look.ink}>{value}</Hand>
          </Fragment>
        );
      })}
      <Print x={60} y={772} size={23} fill={look.print} font={TYPED}>Дата</Print>
      <Hand x={140} y={772} size={36} ink={look.ink}>2 листопада 1943</Hand>
      <Print x={60} y={846} size={23} fill={look.print} font={TYPED}>Підпис</Print>
      <Signature x={180} y={846} ink={look.ink} />
      <Mark id={id} x={640} y={822} r={84} color="#6a4a78" />
      <Notice w={w} y={966} size={26} />
    </Paper>
  );
}

function Hospodarska({ id }: { id: string }) {
  const { w, h } = SAMPLE_SIZE['hospodarska-1946']!;
  const look: Look = { paper: '#e8e0ca', ink: '#33265c', print: '#3f382c', rule: '#7c705a' };
  const cols = [28, 90, 602, 820, 966, 1212];
  const heads = [['№'], ['Прізвище, ім’я, по батькові'], ['Ким є голові двору'], ['Рік', 'народження'], ['Чим займається']];
  const rows = [
    ['1', 'Гончаренко Параска Лук’янівна', 'голова двору', '1911', 'у колгоспі'],
    ['2', 'Гончаренко Петро Іванович', 'син', '1935', 'учень'],
    ['3', 'Гончаренко Галина Іванівна', 'дочка', '1939', '—'],
    ['4'], ['5'],
  ];
  const top = 158, head = 226, row = 68, end = head + row * rows.length;
  return (
    <Paper id={id} w={w} h={h} look={look}>
      <Print x={w / 2} y={62} size={34} fill={look.print} anchor="middle" weight={700} spacing={2}>ПОГОСПОДАРСЬКА КНИГА</Print>
      <Print x={28} y={128} size={24} fill={look.print}>Село</Print>
      <Hand x={98} y={128} size={38} ink={look.ink}>Тиха Криниця</Hand>
      <Print x={520} y={128} size={24} fill={look.print}>Двір №</Print>
      <Hand x={618} y={128} size={38} ink={look.ink}>58</Hand>
      <Print x={960} y={128} size={24} fill={look.print}>Рік</Print>
      <Hand x={1012} y={128} size={38} ink={look.ink}>1946</Hand>
      <g fill="none" stroke={look.rule}>
        <path strokeWidth="2.5" d={`M28 ${top}H1212V${end}H28ZM28 ${head}H1212`} />
        <path strokeWidth="1.5" d={cols.slice(1, -1).map((x) => `M${x} ${top}V${end}`).join('') + rows.slice(1).map((_, i) => `M28 ${head + row * (i + 1)}H1212`).join('')} />
        <path strokeWidth="1.5" d={`M28 ${end + 38}H1212V${end + 112}H28ZM322 ${end + 38}V${end + 112}M620 ${end + 38}V${end + 112}M916 ${end + 38}V${end + 112}`} />
      </g>
      {heads.map((lines, i) => lines.map((t, l) => (
        <Print key={t} x={(cols[i]! + cols[i + 1]!) / 2} y={(lines.length === 1 ? 199 : 187) + l * 25} size={21} fill={look.print} anchor="middle">{t}</Print>
      )))}
      {rows.map((cells, r) => cells.map((t, i) => (
        <Hand key={i} x={i === 0 ? 59 : i === 3 ? 893 : cols[i]! + 16} y={head + row * r + 45} size={36} ink={look.ink} anchor={i === 0 || i === 3 ? 'middle' : undefined}>{t}</Hand>
      )))}
      {([['Хата', '1'], ['Корова', '1'], ['Кури', '6'], ['Город', '0,40 га']] as const).map(([label, value], i) => (
        <Fragment key={label}>
          <Print x={48 + i * 296} y={end + 83} size={23} fill={look.print}>{label}</Print>
          <Hand x={152 + i * 296} y={end + 86} size={36} ink={look.ink}>{value}</Hand>
        </Fragment>
      ))}
      <Notice w={w} y={768} size={36} />
    </Paper>
  );
}

/** Не «фото», а малюнок силуетами: хата, гості, молоді. */
function Foto({ id }: { id: string }) {
  const { w, h } = SAMPLE_SIZE['foto-1958']!;
  const dark = '#4b3f33', mid = '#7d6d5a', soft = '#a89880', light = '#efe6d4';
  const guest = (x: number, s: number, woman: boolean, fill: string) => (
    <g key={x} transform={`translate(${x} 560) scale(${s})`} fill={fill}>
      {woman
        ? <><path d="M-34 0L-44 -150C-44 -196 -28 -212 0 -212S44 -196 44 -150L34 0Z" /><path d="M-26 -236C-30 -274 30 -274 26 -236C26 -214 14 -200 0 -200S-26 -214 -26 -236Z" /><path d="M-14 -206L0 -190L14 -206Z" /></>
        : <><path d="M-32 0L-34 -110L-46 -112C-52 -176 -50 -214 0 -218C50 -214 52 -176 46 -112L34 -110L32 0H4L0 -92L-4 0Z" /><circle cy="-244" r="24" /><path d="M-34 -250C-32 -278 32 -278 34 -250C16 -258 -16 -258 -34 -250Z" /></>}
    </g>
  );
  return (
    <>
      <clipPath id={`${id}-pic`}><rect x="50" y="50" width="860" height="560" /></clipPath>
      <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#d3c7b0" /><stop offset="1" stopColor="#e6dcc8" />
      </linearGradient>
      <rect width={w} height={h} fill="#f3eee1" />
      <rect x="6" y="6" width={w - 12} height={h - 12} fill="none" stroke="#cfc4ac" strokeWidth="2" />
      <g clipPath={`url(#${id}-pic)`}>
        <rect x="50" y="50" width="860" height="560" fill={`url(#${id}-sky)`} />
        {/* сад і хата */}
        <g fill="#bdae95"><circle cx="118" cy="250" r="92" /><circle cx="214" cy="214" r="74" /><circle cx="842" cy="236" r="96" /><circle cx="760" cy="206" r="62" /></g>
        <path d="M112 330H128V470H112ZM836 320H852V470H836Z" fill={soft} />
        <path d="M262 262H700V480H262Z" fill={light} />
        <path d="M222 278C300 226 330 176 372 132H592C634 176 662 226 740 278Z" fill="#9c8b72" />
        <path d="M250 268C330 262 630 262 712 268M300 226C400 220 560 220 664 226M340 176C420 171 540 171 624 176" fill="none" stroke="#86765f" strokeWidth="3" />
        <g fill={mid}><path d="M302 316H372V392H302ZM590 316H660V392H590Z" /></g>
        <path d="M337 316V392M302 354H372M625 316V392M590 354H660" stroke={light} strokeWidth="5" />
        <path d="M50 470C240 452 700 452 910 470V610H50Z" fill="#c4b69c" />
        <path d="M50 556C260 538 720 538 910 556V610H50Z" fill="#b3a489" />
        {guest(142, 0.98, false, '#75664f')}
        {guest(236, 0.92, true, '#8a7a62')}
        {guest(322, 0.98, false, '#6d5f4b')}
        {guest(652, 0.92, true, '#7c6d57')}
        {guest(738, 1, false, '#695b48')}
        {guest(828, 0.9, true, '#8a7a62')}
        {/* він */}
        <g transform="translate(436 584)">
          <path d="M-36 0L-40 -136L-56 -138C-62 -216 -58 -262 0 -268C58 -262 62 -216 56 -138L40 -136L36 0H5L0 -112L-5 0Z" fill={dark} />
          <path d="M-12 -286H12V-262L0 -250L-12 -262Z" fill="#7b6a56" /><path d="M-18 -267L0 -206L18 -267L0 -250Z" fill={light} /><path d="M-5 -250H5L7 -224L0 -212L-7 -224Z" fill={dark} />
          <circle cy="-298" r="29" fill="#8d7b65" />
          <path d="M-31 -298C-34 -340 34 -340 31 -298C22 -318 -8 -320 -31 -298Z" fill={dark} />
          <circle cx="32" cy="-226" r="8" fill={light} /><path d="M32 -218L27 -202M32 -218L37 -202" stroke={light} strokeWidth="3" />
        </g>
        {/* вона */}
        <g transform="translate(536 584)">
          <path d="M-72 0C-60 -70 -36 -120 -32 -156C-44 -204 -34 -244 0 -248C34 -244 44 -204 32 -156C36 -120 60 -70 72 0Z" fill="#fbf6ea" />
          <path d="M-32 -156H32M-22 -146C-28 -90 -38 -50 -44 -6M2 -146V-6M24 -146C30 -90 40 -50 46 -6" fill="none" stroke="#d8ccb5" strokeWidth="3" />
          <path d="M-32 -222C-58 -190 -52 -164 -14 -150M32 -222C58 -190 52 -164 14 -150" fill="none" stroke="#efe6d4" strokeWidth="15" strokeLinecap="round" />
          <path d="M-10 -262H10V-244L0 -234L-10 -244Z" fill="#8f7c65" /><circle cy="-274" r="26" fill="#a08d75" />
          <path d="M-28 -268C-34 -318 34 -318 28 -268C18 -292 -14 -294 -28 -268Z" fill="#5d4e3e" />
          <g fill="#fbf6ea"><circle cx="-24" cy="-294" r="7" /><circle cx="-12" cy="-304" r="8" /><circle cx="2" cy="-308" r="8" /><circle cx="15" cy="-303" r="8" /><circle cx="26" cy="-293" r="7" /></g>
          <path d="M28 -290C46 -250 48 -200 44 -160M32 -286C56 -250 58 -206 58 -172" fill="none" stroke="#fbf6ea" strokeWidth="5" />
          <g fill="#c9b99d"><circle cx="-8" cy="-156" r="11" /><circle cx="8" cy="-158" r="11" /><circle cx="0" cy="-168" r="11" /></g>
          <path d="M-6 -146L-10 -118M6 -146L10 -118" stroke="#8f8069" strokeWidth="4" />
        </g>
      </g>
      <rect x="50" y="50" width="860" height="560" fill="none" stroke="#b6a88d" strokeWidth="2" />
      <path d="M906 6L954 54V6Z" fill="#ddd2bb" />
      <Hand x={480} y={674} size={46} ink="#3b3a5c" anchor="middle">Петро і Ганна. 12 жовтня 1958</Hand>
      <Notice w={w} y={738} size={29} fill="#5a4d38" />
    </>
  );
}

const DOCS: Record<string, (p: { id: string }) => ReactNode> = {
  'metryka-1908': Metryka,
  'shliub-1930': Shliub,
  'svidotstvo-1935': Svidotstvo,
  'spovishchennia-1943': Spovishchennia,
  'foto-1958': Foto,
  'hospodarska-1946': Hospodarska,
};

/** Рамка кадру навколо рядка: з запасом, у межах малюнка, не ближче ніж 440 точок завширшки. */
function frame(r: Region, w: number, h: number): Region {
  const pad = Math.max(26, r.w * 0.06);
  const fw = Math.min(w, Math.max(r.w + pad * 2, 440)), fh = Math.min(h, Math.max(r.h + pad * 2, fw * 0.34));
  const fit = (mid: number, size: number, max: number) => Math.min(Math.max(mid - size / 2, 0), max - size);
  return { x: fit(r.x + r.w / 2, fw, w), y: fit(r.y + r.h / 2, fh, h), w: fw, h: fh };
}

/**
 * Малюнок документа. `region` — частки від 0 до 1 усього малюнка; з `crop` видно лише цей шматок.
 * Напис «Вигаданий документ для показу» є і на цілому малюнку, і на шматку.
 */
export function SampleScan({ name, region, crop, className }: { name: string; region?: Region; crop?: boolean; className?: string }) {
  const id = useId();
  const size = SAMPLE_SIZE[name], Doc = DOCS[name];
  if (!size || !Doc) return null;
  const { w, h } = size;
  const r = region && { x: region.x * w, y: region.y * h, w: region.w * w, h: region.h * h };
  const f = crop && r ? frame(r, w, h) : undefined;
  const strip = f ? f.w * 0.075 : 0;
  const box = f ?? { x: 0, y: 0, w, h };
  const line = box.w * (f ? 0.007 : 0.005);
  return (
    <svg className={className} role="img" aria-label={`${f ? t.mats.piece : t.mats.doc}: ${t.mats.scans[name]}. ${t.mats.sample}.`} width="100%"
      viewBox={[box.x, box.y, box.w, box.h + strip].map((n) => +n.toFixed(1)).join(' ')} xmlns="http://www.w3.org/2000/svg">
      <Doc id={id} />
      {r && (
        <>
          <path fillRule="evenodd" fill="#1d1a12" fillOpacity={f ? 0.14 : 0.26} d={`M0 0H${w}V${h}H0ZM${r.x} ${r.y}h${r.w}v${r.h}h${-r.w}Z`} />
          <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={line} fill="none" stroke="#a5281b" strokeWidth={line} />
        </>
      )}
      {f && (
        <>
          <rect x={f.x} y={f.y + f.h} width={f.w} height={strip + 1} fill="#f4eedd" />
          <Notice w={f.x * 2 + f.w} y={f.y + f.h + strip * 0.68} size={f.w * 0.036} />
        </>
      )}
    </svg>
  );
}
