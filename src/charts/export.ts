// Cijfers als CSV en grafieken als SVG of PNG, volledig in de browser.

export type Cell = string | number | null | undefined;

/** Puntkomma als scheiding; bij Nederlands een decimale komma, zodat Excel het goed leest. */
export function toCsv(rows: Cell[][], locale: string) {
  const comma = locale.startsWith('nl');
  const cell = (v: Cell) => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return comma ? String(v).replace('.', ',') : String(v);
    // Tekst die met = + - @ begint zou een rekenblad als formule uitvoeren.
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return rows.map((row) => row.map(cell).join(';')).join('\r\n');
}

export const fileName = (name: string, extension: string) =>
  `symbios-${name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)}.${extension}`;

export function download(name: string, blob: Blob) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export const downloadCsv = (name: string, rows: Cell[][], locale: string) =>
  // De BOM laat Excel UTF-8 herkennen.
  download(fileName(name, 'csv'), new Blob([String.fromCharCode(0xfeff) + toCsv(rows, locale)], { type: 'text/csv;charset=utf-8' }));

const STYLES = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'font-size', 'font-family', 'font-weight'];

/** Een zelfstandige kopie van de grafiek: de stijlen staan anders in het stylesheet van de pagina. */
export function standalone(svg: SVGSVGElement) {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const originals = [svg, ...svg.querySelectorAll('*')];
  [copy, ...copy.querySelectorAll('*')].forEach((element, i) => {
    const computed = getComputedStyle(originals[i]);
    for (const property of STYLES) {
      const value = computed.getPropertyValue(property);
      if (value) (element as SVGElement).style.setProperty(property, value);
    }
  });
  copy.querySelectorAll('.chart-cursor, .chart-hit').forEach((e) => e.remove());
  const box = svg.getBoundingClientRect();
  const width = Math.round(box.width) || 800;
  const height = Math.round(box.height) || 300;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', String(width));
  copy.setAttribute('height', String(height));
  if (!copy.getAttribute('viewBox')) copy.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  background.setAttribute('width', '100%');
  background.setAttribute('height', '100%');
  background.setAttribute('fill', getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#ffffff');
  copy.insertBefore(background, copy.firstChild);
  return { text: new XMLSerializer().serializeToString(copy), width, height };
}

export function downloadSvg(name: string, svg: SVGSVGElement) {
  download(fileName(name, 'svg'), new Blob([standalone(svg).text], { type: 'image/svg+xml' }));
}

export async function downloadPng(name: string, svg: SVGSVGElement, scale = 2) {
  const { text, width, height } = standalone(svg);
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('afbeelding maken mislukt'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  });
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  canvas.toBlob((blob) => { if (blob) download(fileName(name, 'png'), blob); }, 'image/png');
}
