// De pagina /developers/componenten toont elke bouwsteen uit src/ui/components.tsx. Komt er een bij, dan hoort hij daar ook.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const read = (file: string) => readFileSync(join(process.cwd(), file), 'utf8');

it('toont elke bouwsteen op de componentenpagina', () => {
  const blocks = [...read('src/ui/components.tsx').matchAll(/^export function ([A-Z]\w*)/gm)].map((m) => m[1]);
  const page = read('src/features/developers/Components.tsx');
  expect(blocks.length).toBeGreaterThan(15);
  expect(blocks.filter((name) => !new RegExp(`<${name}\\b`).test(page))).toEqual([]);
});
