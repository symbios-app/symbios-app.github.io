// De ongeveer-locatie komt uit request.cf; geen externe aanroep, afgerond en nooit bewaard.
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { placeOf } from './place';

function call(cf?: Record<string, unknown>) {
  const request = new Request('http://localhost/api/plek');
  if (cf) Object.defineProperty(request, 'cf', { value: cf });
  return createApp().fetch(request, {} as never);
}

describe('/api/plek', () => {
  it('geeft de plek van Cloudflare, afgerond op 0,1°, en laat hem niet bewaren', async () => {
    const res = await call({ latitude: '51.5612', longitude: '5.2687', city: 'Oisterwijk', country: 'NL' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ lat: 51.6, lon: 5.3 });
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('zegt niets zonder plek of met onzin', async () => {
    expect((await call()).status).toBe(204);
    expect((await call({ latitude: '0', longitude: '0' })).status).toBe(204);
    expect(placeOf({ latitude: 'x', longitude: '5' })).toBeNull();
    expect(placeOf({ latitude: '91', longitude: '5' })).toBeNull();
    expect(placeOf({ latitude: 52, longitude: 5 })).toBeNull();
  });
});
