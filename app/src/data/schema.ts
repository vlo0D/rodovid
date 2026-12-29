import { z } from 'zod';
import { broken } from '../core/checks';
import { LIMITS, type Tree } from '../core/types';

/** Номери стають ключами об'єктів і частинами адрес, тож «__proto__», «constructor» чи крапка в них неможливі. */
const id = z.string().regex(/^[\w-]{1,80}$/).refine((s) => !(s in {}));
const status = z.enum(['confirmed', 'family', 'candidate', 'hypothesis', 'rejected']);
const short = z.string().max(LIMITS.short), long = z.string().max(LIMITS.note);
const date = z.object({ text: short, from: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional(), to: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional(), calendar: z.enum(['julian', 'gregorian']).optional() });
const name = z.object({ surname: short.optional(), given: short.optional(), patronymic: short.optional() });
const table = <T extends z.ZodType>(row: T) => z.record(id, row);

export const treeSchema = z.object({
  schemaVersion: z.literal(1), id, title: short, me: id,
  persons: table(z.object({ id, sex: z.enum(['m', 'f', 'u']), living: z.boolean().optional() })),
  unions: table(z.object({ id, partners: z.array(id).max(2), status })),
  links: table(z.object({ id, child: id, parent: id.nullable(), union: id, type: z.enum(['birth', 'adopted', 'step']), status })),
  claims: table(z.object({
    id, subject: id, kind: z.enum(['name', 'maiden', 'variant', 'birth', 'death', 'marriage', 'service', 'note']), name: name.optional(), date: date.optional(),
    place: short.optional(), text: long.optional(), origin: short.optional(), status, preferred: z.boolean(),
  })),
  materials: table(z.object({
    id, type: z.enum(['birth', 'marriage', 'death', 'war', 'photo', 'other']), title: short, year: z.number().int().optional(), date: date.optional(), text: long.optional(),
    checked: z.boolean(), people: z.array(id),
    file: z.discriminatedUnion('kind', [z.object({ kind: z.literal('sample'), name: short }), z.object({ kind: z.literal('stored'), key: id, doc: id.optional(), pages: z.number().int().positive().optional() })]).optional(),
  })),
  citations: table(z.object({ id, claim: id, material: id, quote: z.string().max(4000).optional() })),
  proposals: table(z.object({
    id, title: short, why: z.string().max(4000), material: id,
    items: z.array(z.object({
      id, person: id, kind: z.enum(['birth', 'death', 'variant', 'service']), date: date.optional(), place: short.optional(), name: name.optional(), text: z.string().max(4000).optional(),
      quote: z.string().max(4000), region: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).optional(), sure: z.enum(['high', 'low']),
      seen: short.optional(), state: z.enum(['pending', 'accepted', 'rejected']),
    })),
  })),
});

/** Перетворення старих версій уперед. Ключ — версія, з якої переходимо (S-5). */
const migrations: Record<number, (t: Record<string, unknown>) => Record<string, unknown>> = {};

export class BadTree extends Error { constructor(public reason: 'newer' | 'broken') { super(reason); this.name = 'BadTree'; } }

/** Перевіряє дерево з файла або сховища: будову, посилання між записами. */
export function readTree(raw: unknown): Tree {
  let t = raw as Record<string, unknown>;
  if (!t || typeof t !== 'object') throw new BadTree('broken');
  let v = Number(t.schemaVersion);
  if (v > 1) throw new BadTree('newer');
  while (migrations[v]) { t = migrations[v]!(t); v = Number(t.schemaVersion); }
  const r = treeSchema.safeParse(t);
  if (!r.success) throw new BadTree('broken');
  const tree = r.data as Tree;
  if (broken(tree)) throw new BadTree('broken');
  return tree;
}
