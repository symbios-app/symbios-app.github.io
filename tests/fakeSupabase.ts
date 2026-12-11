// Nagebootste Supabase-client voor tests: tabellen in het geheugen met dezelfde zichtbaarheid als de RLS
// (eigen rijen en rijen van je groepen), de groepsfuncties en Realtime-meldingen. ALLEEN voor tests.
type Row = Record<string, unknown>;
type Message = { payload: { table: string } };
type Listener = { topic: string; cb: (message: Message) => void; channel: object };

let counter = 0;
const id = () => `id-${++counter}`;

export function createFakeSupabase() {
  const tables: Record<string, Row[]> = { groups: [], group_members: [], group_invites: [], follows: [], thresholds: [], measures: [] };
  const users = new Map<string, string>(); // id → e-mail
  const metadata = new Map<string, Record<string, unknown>>(); // id → user_metadata (de gebruiker mag die zelf wijzigen)
  let current: string | null = null;
  const authListeners: ((event: string, session: unknown) => void)[] = [];
  let listeners: Listener[] = [];
  const sent: string[] = [];
  // Beheer: wie beheerder is, de grenzen per bron en de opslaggrenzen (zoals supabase/migrations/20261205120000_beheer.sql).
  const admins = new Set<string>();
  const quota = [
    { source: 'gbif', enabled: true, max_per_minute: 30, max_per_day: 2000, minute_used: 0, day_used: 12, blocked_until: null, errors: 0, official_limit: 'Fair use' },
    { source: 'open-meteo', enabled: true, max_per_minute: 300, max_per_day: 5000, minute_used: 2, day_used: 140, blocked_until: null, errors: 0, official_limit: '10.000/dag' },
  ];
  const storage = { size_mb: 12.7, soft_limit_mb: 300, hard_limit_mb: 400, frozen: false, checked_at: null };

  const session = () => (current ? { user: { id: current, email: users.get(current) ?? null, user_metadata: { ...metadata.get(current) } } } : null);
  const memberOf = (user: string | null, group: unknown) => tables.group_members.some((m) => m.group_id === group && m.user_id === user);
  const visible = (table: string, row: Row, user: string | null) => {
    if (!user) return false;
    if (table === 'groups') return memberOf(user, row.id);
    if (table === 'group_members') return memberOf(user, row.group_id);
    if (table === 'group_invites') return false;
    return row.user_id === user || (row.group_id != null && memberOf(user, row.group_id));
  };
  // Zoals de trigger announce_change: een melding zonder inhoud naar het kanaal van elke betrokken eigenaar.
  const topicsOf = (table: string, rows: Row[]) => [...new Set(rows.flatMap((r) => (table === 'groups' ? [`group:${r.id}`]
    : [r.group_id != null ? `group:${r.group_id}` : '', r.user_id != null ? `user:${r.user_id}` : ''].filter(Boolean))))];
  const notify = (table: string, rows: Row[]) => {
    const topics = topicsOf(table, rows);
    listeners.filter((l) => topics.includes(l.topic)).forEach((l) => l.cb({ payload: { table } }));
  };

  function builder(table: string) {
    let action: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let payload: Row | Row[] | null = null;
    const filters: [string, unknown][] = [];
    const run = () => {
      const user = current;
      const match = (r: Row) => visible(table, r, user) && filters.every(([k, v]) => r[k] === v);
      if (action === 'select') {
        const rows = tables[table].filter(match).map((r) => (table === 'group_members'
          ? { ...r, groups: { name: tables.groups.find((g) => g.id === r.group_id)?.name } } : { ...r }));
        return { data: rows, error: null };
      }
      if (action === 'insert') {
        const added: Row[] = [];
        for (const row of ([] as Row[]).concat(payload as Row)) {
          const full = { id: id(), ...row, updated_by: user, updated_at: new Date().toISOString() };
          if (!visible(table, full, user)) return { data: null, error: { message: 'row-level security', code: '42501' } };
          tables[table].push(full);
          added.push(full);
        }
        notify(table, added);
        return { data: null, error: null };
      }
      const hits = tables[table].filter(match);
      const before = hits.map((r) => ({ ...r }));
      let changed: Row[] = hits;
      if (action === 'update') hits.forEach((r) => Object.assign(r, payload, { updated_by: user, updated_at: new Date().toISOString() }));
      if (action === 'delete') {
        if (table === 'group_members') {
          // Alleen jezelf of (als eigenaar) een ander.
          const allowed = hits.filter((r) => r.user_id === user || tables.group_members.some((m) => m.group_id === r.group_id && m.user_id === user && m.role === 'owner'));
          tables[table] = tables[table].filter((r) => !allowed.includes(r));
          changed = allowed;
        } else tables[table] = tables[table].filter((r) => !hits.includes(r));
      }
      notify(table, [...changed, ...before.filter((_, i) => changed.includes(hits[i]))]);
      return { data: null, error: null };
    };
    const chain = {
      select: () => { action = 'select'; return chain; },
      insert: (row: Row | Row[]) => { action = 'insert'; payload = row; return chain; },
      update: (patch: Row) => { action = 'update'; payload = patch; return chain; },
      delete: () => { action = 'delete'; return chain; },
      eq: (column: string, value: unknown) => { filters.push([column, value]); return chain; },
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve().then(run).then(resolve, reject),
    };
    return chain;
  }

  const rpc = async (name: string, args: Record<string, string>) => {
    const user = current;
    if (name === 'invite_group_name') {
      const invite = tables.group_invites.find((i) => i.code === args.p_code);
      return { data: invite ? tables.groups.find((g) => g.id === invite.group_id)?.name ?? null : null, error: null };
    }
    if (!user) return { data: null, error: { message: 'Niet ingelogd', code: '42501' } };
    if (name === 'is_admin') return { data: admins.has(user), error: null };
    if (name.startsWith('admin_') && !admins.has(user)) return { data: null, error: { message: 'Geen beheerder', code: '42501' } };
    const invalid = { data: null, error: { message: 'Ongeldige grens', code: '22023' } };
    if (name === 'admin_overview') {
      return {
        data: {
          quota: structuredClone(quota), storage: { ...storage },
          tables: Object.entries(tables).map(([table, rows]) => ({ name: table, mb: 0.02, rows: rows.length, keep_days: null })),
          counts: {
            users: users.size, active_week: users.size, groups: tables.groups.length, members: tables.group_members.length,
            follows: tables.follows.length, measures: tables.measures.length, thresholds: tables.thresholds.length,
          },
        },
        error: null,
      };
    }
    if (name === 'admin_set_quota') {
      const a = args as unknown as { p_source: string; p_per_minute: number; p_per_day: number; p_enabled: boolean };
      const row = quota.find((q) => q.source === a.p_source);
      if (!row || a.p_per_minute < 1 || a.p_per_day < 1 || a.p_per_minute > 5000 || a.p_per_day > 100000 || a.p_per_minute > a.p_per_day) return invalid;
      Object.assign(row, { max_per_minute: a.p_per_minute, max_per_day: a.p_per_day, enabled: a.p_enabled });
      return { data: null, error: null };
    }
    if (name === 'admin_set_storage') {
      const a = args as unknown as { p_soft_mb: number; p_hard_mb: number };
      if (a.p_soft_mb < 50 || a.p_hard_mb > 480 || a.p_soft_mb >= a.p_hard_mb) return invalid;
      Object.assign(storage, { soft_limit_mb: a.p_soft_mb, hard_limit_mb: a.p_hard_mb });
      return { data: null, error: null };
    }
    if (name === 'create_group') {
      const group = { id: id(), name: args.p_name, created_by: user };
      tables.groups.push(group);
      const member = { group_id: group.id, user_id: user, role: 'owner', display_name: args.p_display_name };
      tables.group_members.push(member);
      notify('group_members', [member]);
      return { data: group.id, error: null };
    }
    if (name === 'create_invite') {
      if (!memberOf(user, args.p_group)) return { data: null, error: { message: 'Geen lid', code: '42501' } };
      const code = `code-${++counter}`;
      tables.group_invites.push({ code, group_id: args.p_group });
      return { data: code, error: null };
    }
    if (name === 'join_group') {
      const invite = tables.group_invites.find((i) => i.code === args.p_code);
      if (!invite) return { data: null, error: { message: 'ongeldig', code: 'P0002' } };
      const member = { group_id: invite.group_id, user_id: user, role: 'member', display_name: args.p_display_name };
      if (!memberOf(user, invite.group_id)) tables.group_members.push(member);
      notify('group_members', [member]);
      return { data: invite.group_id, error: null };
    }
    return { data: null, error: { message: `onbekende functie ${name}` } };
  };

  const client = {
    auth: {
      getSession: async () => ({ data: { session: session() }, error: null }),
      onAuthStateChange: (cb: (event: string, s: unknown) => void) => {
        authListeners.push(cb);
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      signInWithOtp: async ({ email }: { email: string }) => { sent.push(email); return { data: {}, error: null }; },
      signInWithOAuth: async () => ({ data: { provider: 'google', url: null }, error: null }),
      updateUser: async ({ data }: { data: Record<string, unknown> }) => {
        if (!current) return { data: { user: null }, error: { message: 'Niet ingelogd', code: '42501' } };
        metadata.set(current, { ...metadata.get(current), ...data });
        const s = session();
        authListeners.forEach((cb) => cb('USER_UPDATED', s));
        return { data: { user: s!.user }, error: null };
      },
      signOut: async () => { current = null; authListeners.forEach((cb) => cb('SIGNED_OUT', null)); return { error: null }; },
    },
    from: (table: string) => builder(table),
    rpc,
    realtime: { setAuth: async () => {} },
    channel: (topic: string, options?: { config?: { private?: boolean } }) => {
      let cb: Listener['cb'] | null = null;
      const channel = {
        on: (type: string, filter: { event: string }, fn: Listener['cb']) => { if (type === 'broadcast' && filter.event === 'change') cb = fn; return channel; },
        subscribe: () => {
          // Zoals de policy op realtime.messages: alleen privé, je eigen kanaal en dat van je groepen.
          const allowed = options?.config?.private === true
            && (topic === `user:${current}` || (topic.startsWith('group:') && memberOf(current, topic.slice(6))));
          if (allowed && cb) listeners.push({ topic, cb, channel });
          return channel;
        },
      };
      return channel;
    },
    removeChannel: async (channel: object) => { listeners = listeners.filter((l) => l.channel !== channel); },
  };

  return {
    client,
    sent,
    tables,
    /** Een gebruiker die bestaat (met e-mail). */
    addUser: (userId: string, email: string) => users.set(userId, email),
    /** Deze gebruiker beheerder maken (in de echte database met de hand, via SQL). */
    makeAdmin: (userId: string) => admins.add(userId),
    /** Deze gebruiker heeft in het account aangezet ontwikkelaar te zijn. */
    makeDeveloper: (userId: string) => metadata.set(userId, { ...metadata.get(userId), developer: true }),
    quota,
    storage,
    /** Als deze gebruiker ingelogd zijn (zonder authenticatiemelding). */
    signInAs: (userId: string | null) => { current = userId; },
    /** Iets doen namens een andere gebruiker (bv. een ander groepslid), daarna terug. */
    asUser: async <T,>(userId: string, task: () => Promise<T>) => {
      const before = current;
      current = userId;
      try {
        return await task();
      } finally {
        current = before;
      }
    },
  };
}
