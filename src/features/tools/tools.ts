// De tools van Symbios: op de startpagina onder de grond, elk met een eigen pagina (/tools/<id>) waar je eerst een plek kiest.
import { areaPath } from '../../data/areas';
import type { Glyph, Tone } from '../../ui/tones';

export type ToolId = 'voorspellen' | 'verbanden' | 'excel' | 'eigen-gegevens' | 'vergelijken' | 'rapport' | 'kaartlagen' | 'volgen';

export type Tool = {
  id: ToolId; glyph: Glyph; tone: Tone | null;
  /** Waar je na het kiezen van een plek uitkomt; zonder `target` gaat de kaart rechtstreeks naar `direct`. */
  target?: (ref: string, name?: string) => string;
  direct?: string;
};

/** Een tabblad (en een kop om naartoe te scrollen) van het dashboard van een plek. */
function dashboard(tab: string, anchor: string) {
  return (ref: string, name?: string) => {
    const path = areaPath(ref, name);
    const [base, query = ''] = path.split('?');
    const params = new URLSearchParams(query);
    if (tab) params.set('tab', tab);
    const search = params.toString();
    return `${base}${search ? `?${search}` : ''}#${anchor}`;
  };
}

export const TOOLS: Tool[] = [
  { id: 'kaartlagen', glyph: 'map', tone: 'earth', target: dashboard('', 'gebiedskaart') },
  { id: 'vergelijken', glyph: 'compare', tone: 'water', direct: '/vergelijken' },
  { id: 'rapport', glyph: 'report', tone: null, target: (ref, name) => `${areaPath(ref)}/rapport${name ? `?naam=${encodeURIComponent(name)}` : ''}` },
  { id: 'voorspellen', glyph: 'forecast', tone: 'warm', target: dashboard('analyse', 'voorspelling') },
  { id: 'verbanden', glyph: 'relations', tone: 'air', target: dashboard('analyse', 'verbanden') },
  { id: 'excel', glyph: 'table', tone: 'life' },
  { id: 'eigen-gegevens', glyph: 'upload', tone: 'bloom', target: dashboard('beheer', 'eigen') },
  { id: 'volgen', glyph: 'manage', tone: 'dry', target: dashboard('beheer', 'drempels') },
];

/** Hoe de tools onder de grond gegroepeerd staan: één groep per grondlaag. */
export const TOOL_GROUPS: { id: 'look' | 'ahead' | 'data' | 'follow'; tools: ToolId[] }[] = [
  { id: 'look', tools: ['kaartlagen', 'vergelijken', 'rapport'] },
  { id: 'ahead', tools: ['voorspellen', 'verbanden'] },
  { id: 'data', tools: ['excel', 'eigen-gegevens'] },
  { id: 'follow', tools: ['volgen'] },
];

export const toolPath = (tool: Tool) => tool.direct ?? `/tools/${tool.id}`;
export const toolById = (id: string | undefined) => TOOLS.find((t) => t.id === id);
