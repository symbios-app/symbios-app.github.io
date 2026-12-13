// @vitest-environment jsdom
// Accounts en groepen met een nagebootste Supabase (tests/fakeSupabase.ts): geen echte aanroepen.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import { PreferencesProvider } from '../src/app/preferences';
import { areaPath, pointRef } from '../src/data/areas';
import { followed, measures, thresholds } from '../src/data/local';
import { account, resetAccountForTests, startAccount } from '../src/data/remote/account';
import { useClientForTests } from '../src/data/remote/client';
import { AUTH_STORAGE_KEY } from '../src/data/remote/config';
import { nl } from '../src/i18n/nl';
import { createFakeSupabase } from './fakeSupabase';
import { fakeFetch } from './fakeSources';

const open = (path: string) => render(
  <PreferencesProvider>
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  </PreferencesProvider>,
);
const wait = { timeout: 25_000 };
let fake: ReturnType<typeof createFakeSupabase>;

beforeAll(() => { vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => fakeFetch(String(url), init))); });
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  fake = createFakeSupabase();
  fake.addUser('anna', 'anna@example.invalid');
  fake.addUser('bas', 'bas@example.invalid');
  fake.signInAs('anna');
  useClientForTests(fake.client);
  resetAccountForTests();
  localStorage.setItem(AUTH_STORAGE_KEY, 'sessie');
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  for (const store of [followed, thresholds, measures]) store.reset();
  resetAccountForTests();
});

/** Anna maakt een groep en Bas wordt lid (rechtstreeks in de nagebootste database). */
async function teamWithBas() {
  const group = (await fake.client.rpc('create_group', { p_name: 'Beheerteam', p_display_name: 'Anna' })).data as string;
  const code = (await fake.client.rpc('create_invite', { p_group: group })).data as string;
  await fake.asUser('bas', () => fake.client.rpc('join_group', { p_code: code, p_display_name: 'Bas' }));
  return group;
}

describe('account', () => {
  it('laadt niets zonder sessie', async () => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    const spy = vi.spyOn(fake.client.auth, 'getSession');
    await startAccount();
    expect(account.get().status).toBe('off');
    expect(spy).not.toHaveBeenCalled();
  });

  it('stuurt een inloglink en zegt dat het e-mailadres niet gedeeld wordt', async () => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    fake.signInAs(null);
    open('/inloggen');
    fireEvent.change(await screen.findByLabelText(nl.account.email), { target: { value: 'iemand@example.invalid' } });
    fireEvent.click(screen.getByRole('button', { name: nl.account.sendLink }));
    await screen.findByText(nl.account.linkSent('iemand@example.invalid'), {}, wait);
    expect(fake.sent).toEqual(['iemand@example.invalid']);
    expect(screen.getByText(nl.account.privacy)).toBeTruthy();
  });

  it('maakt een groep en ziet een nieuw lid direct verschijnen', { timeout: 60_000 }, async () => {
    open('/mijn');
    await screen.findByText(nl.account.signedInAs('anna@example.invalid'), {}, wait);
    const form = screen.getByRole('form', { name: nl.account.newGroup });
    fireEvent.change(within(form).getByLabelText(nl.account.groupName), { target: { value: 'Beheerteam' } });
    fireEvent.change(within(form).getByLabelText(nl.account.yourName), { target: { value: 'Anna' } });
    fireEvent.click(within(form).getByRole('button', { name: nl.account.create }));
    await screen.findByRole('heading', { name: 'Beheerteam' }, wait);
    expect(screen.getByText(nl.account.members(1))).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: nl.account.invite }));
    const link = await screen.findByLabelText(nl.account.inviteLink, {}, wait) as HTMLInputElement;
    const code = decodeURIComponent(link.value.split('/groep/')[1]);
    // Bas wordt lid in een andere browser: via Realtime verschijnt dat hier.
    await fake.asUser('bas', () => fake.client.rpc('join_group', { p_code: code, p_display_name: 'Bas' }));
    await screen.findByText(nl.account.members(2), {}, wait);
    expect(screen.getByText('Bas')).toBeTruthy();
  });

  it('deelt een waarschuwing met de groep en toont een wijziging van een ander lid direct', { timeout: 60_000 }, async () => {
    const group = await teamWithBas();
    open(`${areaPath(pointRef(52.3, 5.11, 1000), 'Proefplek')}&tab=beheer`);
    await screen.findByRole('heading', { name: nl.limits.title }, wait);
    const form = screen.getByRole('form', { name: nl.limits.add });
    fireEvent.change(within(form).getByLabelText(new RegExp(`^${nl.limits.variable}`)), { target: { value: 'ammonia' } });
    fireEvent.change(within(form).getByLabelText(nl.limits.value), { target: { value: '1,5' } });
    fireEvent.change(await within(form).findByLabelText(nl.account.owner, {}, wait), { target: { value: group } });
    fireEvent.click(within(form).getByRole('button', { name: nl.limits.add }));
    await waitFor(() => expect(fake.tables.thresholds).toHaveLength(1), wait);
    expect(fake.tables.thresholds[0]).toMatchObject({ group_id: group, user_id: null, variable: 'ammonia', limit: 1.5 });
    // Niets in de browser opgeslagen: het staat in het account van de groep.
    expect(thresholds.get()).toEqual([]);

    // Bas zet de grens op 9: Anna ziet dat zonder te verversen, met zijn naam erbij.
    const rowId = fake.tables.thresholds[0].id;
    await fake.asUser('bas', () => fake.client.from('thresholds').update({ limit: 9 }).eq('id', rowId) as unknown as Promise<unknown>);
    expect((await screen.findAllByText(new RegExp(`${nl.variables.ammonia.name} ${nl.limits.above} 9`), {}, wait)).length).toBeGreaterThan(0);
    await waitFor(() => expect(document.querySelector('.tag-group')?.getAttribute('title')).toContain('Bas'), wait);
    expect(screen.getAllByText('Beheerteam').length).toBeGreaterThan(0);
  });

  it('zet gegevens uit deze browser over naar het account', { timeout: 60_000 }, async () => {
    localStorage.setItem('symbios:drempels', JSON.stringify([{ id: 'x1', ref: 'punt~52,5,1000', area: 'Plek', variable: 'pm25', operator: 'above', limit: 5 }]));
    localStorage.setItem('symbios:volglijst', JSON.stringify([{ ref: 'punt~52,5,1000', name: 'Plek' }]));
    for (const store of [followed, thresholds, measures]) store.reset();
    open('/mijn');
    fireEvent.click(await screen.findByRole('button', { name: nl.account.importButton }, wait));
    await waitFor(() => expect(fake.tables.thresholds).toHaveLength(1), wait);
    expect(fake.tables.thresholds[0]).toMatchObject({ user_id: 'anna', group_id: null, variable: 'pm25' });
    expect(fake.tables.follows[0]).toMatchObject({ user_id: 'anna', ref: 'punt~52,5,1000' });
    await waitFor(() => expect(thresholds.get()).toEqual([]), wait);
    expect(followed.get()).toEqual([]);
  });
});

describe('beheer', () => {
  it('toont het paneel alleen aan een beheerder', { timeout: 60_000 }, async () => {
    open('/beheer');
    await screen.findByText(nl.admin.noAccess, {}, wait);
    expect(screen.queryByRole('link', { name: nl.admin.title })).toBeNull();
  });

  it('toont gebruik, opslag en aantallen, en past grenzen aan binnen wat mag', { timeout: 60_000 }, async () => {
    fake.makeAdmin('anna');
    open('/beheer');
    await screen.findByRole('heading', { name: nl.admin.api }, wait);
    // De link staat in de voet, alleen voor beheerders.
    expect(screen.getByRole('link', { name: nl.admin.title })).toBeTruthy();
    expect(screen.getByText(nl.admin.activeWeek(2))).toBeTruthy();
    const table = screen.getByRole('table', { name: nl.admin.api });
    expect(within(table).getByText('140 / 5.000')).toBeTruthy();

    // Grenzen van Open-Meteo lager zetten.
    const form = screen.getByRole('form', { name: nl.admin.editQuota });
    fireEvent.change(within(form).getByLabelText(nl.admin.source), { target: { value: 'open-meteo' } });
    fireEvent.change(within(form).getByLabelText(nl.admin.perDay), { target: { value: '4000' } });
    fireEvent.click(within(form).getByRole('button', { name: nl.admin.save }));
    await waitFor(() => expect(fake.quota.find((q) => q.source === 'open-meteo')!.max_per_day).toBe(4000), wait);
    await waitFor(() => expect(within(screen.getByRole('table', { name: nl.admin.api })).getByText('140 / 4.000')).toBeTruthy(), wait);

    // Een opslaggrens boven 480 MB weigert de database; de pagina zegt wat wel mag.
    const storage = screen.getByRole('form', { name: nl.admin.storage });
    fireEvent.change(within(storage).getByLabelText(nl.admin.hardLimit), { target: { value: '600' } });
    fireEvent.submit(storage);
    expect(await screen.findByText(nl.admin.invalid, {}, wait)).toBeTruthy();
    expect(fake.storage.hard_limit_mb).toBe(400);
  });
});

describe('developers', () => {
  it('toont de pagina pas als je in het account aanzet dat je ontwikkelaar bent', { timeout: 60_000 }, async () => {
    open('/developers');
    expect(await screen.findByText(nl.developers.turnOn, {}, wait)).toBeTruthy();
    expect(screen.queryByRole('link', { name: nl.nav.developers })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: nl.account.toMine }));
    fireEvent.click(await screen.findByRole('checkbox', { name: nl.account.developer }, wait));
    await waitFor(() => expect(screen.getAllByRole('link', { name: nl.nav.developers }).length).toBeGreaterThan(0), wait);
    expect(account.get().developer).toBe(true);
    fireEvent.click(screen.getAllByRole('link', { name: nl.nav.developers })[0]);
    expect((await screen.findByRole('link', { name: nl.developers.testOpen }, wait)).getAttribute('href')).toBe('/developers/api-test');
  });

  it('toont de pagina altijd aan een beheerder, zonder keuze in het account', { timeout: 60_000 }, async () => {
    fake.makeAdmin('anna');
    open('/mijn');
    await screen.findByRole('link', { name: nl.admin.title }, wait);
    expect(screen.queryByRole('checkbox', { name: nl.account.developer })).toBeNull();
    fireEvent.click(screen.getAllByRole('link', { name: nl.nav.developers })[0]);
    expect(await screen.findByRole('link', { name: nl.developers.testOpen }, wait)).toBeTruthy();
  });

  it('toont de changelogs van alle versies onder Developers', { timeout: 60_000 }, async () => {
    fake.makeDeveloper('anna');
    open('/developers');
    fireEvent.click(await screen.findByRole('link', { name: nl.developers.changelogsOpen }, wait));
    expect(await screen.findByRole('heading', { level: 2, name: 'V1.0' }, wait)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'beta1' })).toBeTruthy();
  });

  it('wisselt tabbladen met de pijltjes op de ontwerponderdelen', { timeout: 60_000 }, async () => {
    fake.makeDeveloper('anna');
    open('/developers/componenten');
    const first = await screen.findByRole('tab', { name: `${nl.components.example} A` }, wait);
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe(`${nl.components.example} B`);
  });
});
