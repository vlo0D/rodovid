export type Id = string;
export type Sex = 'm' | 'f' | 'u';
export type Status = 'confirmed' | 'family' | 'candidate' | 'hypothesis' | 'rejected';

/** AD-5: текст як у джерелі плюс межі. Межі — ISO-дні, кінці включно. */
export interface FuzzyDate {
  text: string;
  from?: string;
  to?: string;
  calendar?: 'julian' | 'gregorian';
}

export interface Name {
  surname?: string;
  given?: string;
  patronymic?: string;
}

export interface Person {
  id: Id;
  sex: Sex;
  /** true — точно жива, false — точно померла, undefined — невідомо */
  living?: boolean;
}

/** Сімейна група: пара, один відомий із батьків або лише діти, якщо батьків не знаємо. */
export interface Union {
  id: Id;
  partners: Id[];
  status: Status;
}

/** parent === null: діти однієї родини, чиїх батьків ще не знаємо. */
export interface ParentLink {
  id: Id;
  child: Id;
  parent: Id | null;
  union: Id;
  type: 'birth' | 'adopted' | 'step';
  status: Status;
}

export type ClaimKind = 'name' | 'maiden' | 'variant' | 'birth' | 'death' | 'marriage' | 'service' | 'note';

export interface Claim {
  id: Id;
  /** Людина або сімейна група (для шлюбу). */
  subject: Id;
  kind: ClaimKind;
  name?: Name;
  date?: FuzzyDate;
  place?: string;
  text?: string;
  /** Звідки відомо, якщо немає матеріалу: «розповіла мама». */
  origin?: string;
  status: Status;
  preferred: boolean;
}

export type MaterialType = 'birth' | 'marriage' | 'death' | 'war' | 'photo' | 'other';

export interface Material {
  id: Id;
  type: MaterialType;
  title: string;
  year?: number;
  /** Дата словами, коли року замало: «бл. 1960». */
  date?: FuzzyDate;
  text?: string;
  checked: boolean;
  people: Id[];
  file?: { kind: 'sample'; name: string } | { kind: 'stored'; key: string; /** Сам PDF; key тоді — картинка першої сторінки. */ doc?: string; pages?: number };
}

export interface Citation {
  id: Id;
  claim: Id;
  material: Id;
  /** INV-9: як написано в документі. */
  quote?: string;
}

export interface ProposalItem {
  id: Id;
  person: Id;
  kind: 'birth' | 'death' | 'variant' | 'service';
  date?: FuzzyDate;
  place?: string;
  name?: Name;
  text?: string;
  quote: string;
  /** Рядок на скані, частки від 0 до 1. */
  region?: { x: number; y: number; w: number; h: number };
  sure: 'high' | 'low';
  /** Текст головного факту, коли пропозицію створили (A-8). */
  seen?: string;
  state: 'pending' | 'accepted' | 'rejected';
}

export interface Proposal {
  id: Id;
  title: string;
  why: string;
  material: Id;
  items: ProposalItem[];
}

export interface Tables {
  persons: Person;
  unions: Union;
  links: ParentLink;
  claims: Claim;
  materials: Material;
  citations: Citation;
  proposals: Proposal;
}
export type TableName = keyof Tables;

export type Tree = {
  schemaVersion: 1;
  id: Id;
  title: string;
  me: Id;
} & { [K in TableName]: Record<Id, Tables[K]> };

/** Найбільша довжина текстів. Ядро обрізає довше, а читання файла відхиляє: інакше збережене дерево не відкрилося б. */
export const LIMITS = { short: 400, note: 200_000 };

export const TABLES: TableName[] = ['persons', 'unions', 'links', 'claims', 'materials', 'citations', 'proposals'];
