// Тести працюють у Node, а @types/node у проєкті немає: описуємо лише те, що використано.
declare const Buffer: { from(s: string, encoding?: 'utf8' | 'base64'): never };
declare const process: { env: Record<string, string | undefined> };
