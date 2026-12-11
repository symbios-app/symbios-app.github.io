// Account, groepen en de gedeelde items (volglijst, waarschuwingen, maatregelen) uit Supabase.
// Alleen actief met een sessie; elke wijziging door een ander groepslid komt via Realtime binnen (privékanalen:
// user:<id> en group:<id>; de database bepaalt wie welk kanaal mag horen, zie docs/decisions/026-zero-trust.md).
// Wat iemand mag zien of wijzigen bepaalt de database (RLS), niet deze code.
import { useSyncExternalStore } from 'react';
import type { SupabaseClient, Session } from '@supabase/supabase-js';
import type { Operator } from '../../../shared/threshold';
import type { MeasureKind, VariableId } from '../types';
import { getClient, hasSession } from './client';
import { RETURN_KEY } from './config';

export type Member = { userId: string; name: string; role: 'owner' | 'member' };
export type Group = { id: string; name: string; role: 'owner' | 'member'; members: Member[] };
/** groupId null = van de gebruiker zelf. */
export type Stamp = { groupId: string | null; updatedBy: string | null; updatedAt: string };
export type RemoteFollow = { id: string; ref: string; name: string } & Stamp;
export type RemoteThreshold = { id: string; ref: string; area: string; variable: VariableId; operator: Operator; limit: number } & Stamp;
export type RemoteMeasure = { id: string; ref: string; date: string; kind: MeasureKind; note: string } & Stamp;

export type AccountState = {
  status: 'off' | 'loading' | 'in';
  user: { id: string; email: string | null } | null;
  groups: Group[];
  follows: RemoteFollow[];
  thresholds: RemoteThreshold[];
  measures: RemoteMeasure[];
  /** Beheerder (public.admins)? Alleen om de link en de pagina te tonen; de database controleert het zelf. */
  admin: boolean;
  /** Zelf aangezet in het account (user_metadata.developer): toont de pagina's voor ontwikkelaars. Geeft geen rechten. */
  developer: boolean;
  error: string | null;
};

const EMPTY: AccountState = {
  status: 'off', user: null, groups: [], follows: [], thresholds: [], measures: [], admin: false, developer: false, error: null,
};
let state = EMPTY;
const listeners = new Set<() => void>();
function set(part: Partial<AccountState>) {
  state = { ...state, ...part };
  listeners.forEach((l) => l());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const get = () => state;
export const account = { get, subscribe, use: () => useSyncExternalStore(subscribe, get, get) };

/** Ziet de pagina's voor ontwikkelaars: beheerders en wie dat in het account heeft aangezet. Alleen weergave. */
export const seesDeveloperPages = (s: AccountState) => s.status === 'in' && (s.admin || s.developer);
const isDeveloper = (user: { user_metadata?: Record<string, unknown> } | null) => user?.user_metadata?.developer === true;

/* eslint-disable @typescript-eslint/no-explicit-any */
const stamp = (r: any): Stamp => ({ groupId: r.group_id ?? null, updatedBy: r.updated_by ?? null, updatedAt: r.updated_at ?? '' });
export const toFollow = (r: any): RemoteFollow => ({ id: r.id, ref: r.ref, name: r.name, ...stamp(r) });
export const toThreshold = (r: any): RemoteThreshold => ({
  id: r.id, ref: r.ref, area: r.area, variable: r.variable, operator: r.operator, limit: Number(r.limit), ...stamp(r),
});
export const toMeasure = (r: any): RemoteMeasure => ({ id: r.id, ref: r.ref, date: r.date, kind: r.kind, note: r.note ?? '', ...stamp(r) });

/** Lidmaatschappen (met groepsnaam) naar groepen; `me` bepaalt de eigen rol. */
export function toGroups(rows: any[], me: string): Group[] {
  const byId = new Map<string, Group>();
  for (const r of rows) {
    const group: Group = byId.get(r.group_id) ?? { id: r.group_id, name: r.groups?.name ?? '', role: 'member', members: [] };
    group.members.push({ userId: r.user_id, name: r.display_name, role: r.role });
    if (r.user_id === me) group.role = r.role;
    byId.set(r.group_id, group);
  }
  return [...byId.values()]
    .map((g) => ({ ...g, members: g.members.sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner') || a.name.localeCompare(b.name)) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export class AccountError extends Error {}

/** Supabase-fout naar een melding; databasecodes van de groepsfuncties krijgen een eigen soort. */
function check<T>(result: { data?: T; error: { message: string; code?: string } | null }): T {
  if (result.error) {
    const code = result.error.code;
    throw new AccountError(code === '54000' ? 'limit' : code === 'P0002' ? 'invite' : code === '42501' ? 'denied' : code === '22023' ? 'invalid' : result.error.message);
  }
  return result.data as T;
}

let started: Promise<void> | null = null;
let db: SupabaseClient | null = null;
type Channel = ReturnType<SupabaseClient['channel']>;
/** Open kanalen per onderwerp; pas na setAuth (anders weigert Realtime een privékanaal). */
const channels = new Map<string, Channel>();
let live = false;
let currentUser: string | null = null;
const pending = new Map<string, ReturnType<typeof setTimeout>>();

async function loadGroups() {
  if (!db || !currentUser) return;
  const rows = check(await db.from('group_members').select('group_id, user_id, role, display_name, groups(name)'));
  set({ groups: toGroups(rows ?? [], currentUser) });
  syncChannels();
}
const TABLES = { follows: toFollow, thresholds: toThreshold, measures: toMeasure } as const;
type Table = keyof typeof TABLES;
async function loadTable(table: Table) {
  if (!db) return;
  const rows = check(await db.from(table).select('*'));
  const map = TABLES[table] as (r: unknown) => unknown;
  set({ [table]: ((rows ?? []) as unknown[]).map(map) } as Partial<AccountState>);
}
const loadAll = () => Promise.all([loadGroups(), loadTable('follows'), loadTable('thresholds'), loadTable('measures')]);

async function loadAdmin() {
  try {
    return (await db!.rpc('is_admin')).data === true;
  } catch {
    return false;
  }
}

/** Een melding bevat alleen de tabelnaam; de rijen zelf komen opnieuw via de API (met RLS). */
function changed(table: string) {
  if (table in TABLES) soon(table, () => loadTable(table as Table));
  // Een ander lidmaatschap verandert ook welke items zichtbaar zijn.
  else soon('alles', loadAll);
}

/** Het eigen kanaal en één per groep; kanalen van groepen waar je niet meer in zit gaan dicht. */
function syncChannels() {
  if (!db || !currentUser || !live) return;
  const wanted = new Set([`user:${currentUser}`, ...state.groups.map((g) => `group:${g.id}`)]);
  for (const [topic, ch] of channels) {
    if (!wanted.has(topic)) { void db.removeChannel(ch); channels.delete(topic); }
  }
  for (const topic of wanted) {
    if (channels.has(topic)) continue;
    const ch = db.channel(topic, { config: { private: true } })
      .on('broadcast', { event: 'change' }, (message: { payload?: { table?: unknown } }) => changed(String(message.payload?.table ?? '')));
    ch.subscribe();
    channels.set(topic, ch);
  }
}

async function closeChannels() {
  live = false;
  const open = [...channels.values()];
  channels.clear();
  if (db) await Promise.all(open.map((ch) => db!.removeChannel(ch)));
}

/** Meerdere meldingen kort na elkaar samen afhandelen. */
function soon(key: string, run: () => Promise<unknown>) {
  clearTimeout(pending.get(key));
  pending.set(key, setTimeout(() => { void run().catch((e) => set({ error: String((e as Error).message) })); }, 250));
}

async function apply(session: Session | null) {
  const user = session?.user ?? null;
  if (!user) {
    await closeChannels();
    currentUser = null;
    set({ ...EMPTY });
    return;
  }
  if (user.id === currentUser) {
    // Zelfde gebruiker (token vernieuwd of gegevens gewijzigd): alleen de keuze voor ontwikkelaars kan anders zijn.
    if (state.developer !== isDeveloper(user)) set({ developer: isDeveloper(user) });
    return;
  }
  currentUser = user.id;
  set({ status: 'loading', user: { id: user.id, email: user.email ?? null }, developer: isDeveloper(user), error: null });
  await loadAll();
  set({ status: 'in', admin: await loadAdmin() });
  // Realtime: privékanalen met de sessie van de gebruiker; bij elke melding opnieuw lezen.
  await db!.realtime.setAuth();
  live = true;
  syncChannels();
}

/** Start als er een sessie is (of `force`, bij inloggen). Zonder sessie wordt de bibliotheek niet geladen. */
export function startAccount(force = false): Promise<void> {
  if (!force && !hasSession()) return Promise.resolve();
  started ??= (async () => {
    set({ status: 'loading' });
    db = await getClient();
    db.auth.onAuthStateChange((_event, session) => { setTimeout(() => { void apply(session).catch((e) => set({ error: String(e.message) })); }, 0); });
    const { data } = await db.auth.getSession();
    await apply(data.session);
    if (!data.session) set({ status: 'off' });
  })().catch((e) => {
    started = null;
    set({ status: 'off', error: String((e as Error).message) });
  });
  return started;
}

async function client() {
  await startAccount(true);
  if (!db) throw new AccountError('offline');
  return db;
}
const me = () => {
  if (!currentUser) throw new AccountError('denied');
  return currentUser;
};
const owner = (groupId: string | null) => (groupId ? { group_id: groupId, user_id: null } : { user_id: me(), group_id: null });

// ─── Inloggen
const redirect = () => `${window.location.origin}/auth/terug`;
export function rememberReturn(path: string) {
  try { localStorage.setItem(RETURN_KEY, path); } catch { /* geen opslag */ }
}
export function takeReturn() {
  try {
    const path = localStorage.getItem(RETURN_KEY);
    localStorage.removeItem(RETURN_KEY);
    // Alleen een pad op deze site: geen //host en geen backslash (die maakt een browser van /\host ook //host).
    return path && path.startsWith('/') && !path.startsWith('//') && !path.includes('\\') ? path : null;
  } catch {
    return null;
  }
}
export async function signInWithEmail(email: string) {
  check(await (await client()).auth.signInWithOtp({ email, options: { emailRedirectTo: redirect(), shouldCreateUser: true } }));
}
export async function signInWithGoogle() {
  const { error } = await (await client()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect() } });
  check({ error });
}
export async function signOut() {
  check(await (await client()).auth.signOut());
}
/** Ontwikkelaar aan of uit, in de eigen gebruikersgegevens (user_metadata, die de gebruiker zelf mag wijzigen). */
export async function setDeveloper(on: boolean) {
  me();
  const { data, error } = await (await client()).auth.updateUser({ data: { developer: on } });
  check({ error });
  set({ developer: isDeveloper(data.user) });
}

// ─── Groepen
export async function createGroup(name: string, displayName: string) {
  const id = check(await (await client()).rpc('create_group', { p_name: name, p_display_name: displayName })) as string;
  await loadGroups();
  return id;
}
export async function createInvite(groupId: string) {
  return check(await (await client()).rpc('create_invite', { p_group: groupId })) as string;
}
export async function inviteGroupName(code: string) {
  return check(await (await getClient()).rpc('invite_group_name', { p_code: code })) as string | null;
}
export async function joinGroup(code: string, displayName: string) {
  const id = check(await (await client()).rpc('join_group', { p_code: code, p_display_name: displayName })) as string;
  await loadAll();
  return id;
}
export async function leaveGroup(groupId: string) {
  check(await (await client()).from('group_members').delete().eq('group_id', groupId).eq('user_id', me()));
  await loadAll();
}
export async function removeMember(groupId: string, userId: string) {
  check(await (await client()).from('group_members').delete().eq('group_id', groupId).eq('user_id', userId));
  await loadGroups();
}
export async function deleteGroup(groupId: string) {
  check(await (await client()).from('groups').delete().eq('id', groupId));
  await loadAll();
}

// ─── Items (persoonlijk of van een groep)
export async function addRemoteFollow(ref: string, name: string, groupId: string | null) {
  check(await (await client()).from('follows').insert({ ref, name, ...owner(groupId) }));
  await loadTable('follows');
}
export async function addRemoteThreshold(t: Omit<RemoteThreshold, keyof Stamp | 'id'>, groupId: string | null) {
  check(await (await client()).from('thresholds').insert({ ref: t.ref, area: t.area, variable: t.variable, operator: t.operator, limit: t.limit, ...owner(groupId) }));
  await loadTable('thresholds');
}
export async function addRemoteMeasure(m: Omit<RemoteMeasure, keyof Stamp | 'id'>, groupId: string | null) {
  check(await (await client()).from('measures').insert({ ref: m.ref, date: m.date, kind: m.kind, note: m.note.trim().slice(0, 200), ...owner(groupId) }));
  await loadTable('measures');
}
export async function removeRemote(table: Table, id: string) {
  check(await (await client()).from(table).delete().eq('id', id));
  await loadTable(table);
}
/** Delen met een groep, of terug naar alleen jezelf (groupId null). */
export async function moveRemote(table: Table, id: string, groupId: string | null) {
  check(await (await client()).from(table).update(owner(groupId)).eq('id', id));
  await loadTable(table);
}

/** Alleen voor tests: alles terug naar af. */
// ─── Beheer (supabase/migrations/20261205120000_beheer.sql): elke functie controleert zelf of je beheerder bent.
export type QuotaRow = {
  source: string; enabled: boolean; max_per_minute: number; max_per_day: number; minute_used: number; day_used: number;
  blocked_until: string | null; errors: number; official_limit: string | null;
};
export type Overview = {
  quota: QuotaRow[];
  storage: { size_mb: number; soft_limit_mb: number; hard_limit_mb: number; frozen: boolean; checked_at: string | null };
  tables: { name: string; mb: number; rows: number; keep_days: number | null }[];
  counts: { users: number; active_week: number; groups: number; members: number; follows: number; measures: number; thresholds: number };
};
export async function adminOverview() {
  return check(await (await client()).rpc('admin_overview')) as Overview;
}
export async function adminSetQuota(source: string, perMinute: number, perDay: number, enabled: boolean) {
  check(await (await client()).rpc('admin_set_quota', { p_source: source, p_per_minute: perMinute, p_per_day: perDay, p_enabled: enabled }));
}
export async function adminSetStorage(softMb: number, hardMb: number) {
  check(await (await client()).rpc('admin_set_storage', { p_soft_mb: softMb, p_hard_mb: hardMb }));
}

export function resetAccountForTests() {
  started = null;
  db = null;
  channels.clear();
  live = false;
  currentUser = null;
  state = EMPTY;
}
