import { neon } from '@neondatabase/serverless'

export type Row = Record<string, any>
export type Query = (text: string, params?: unknown[]) => Promise<Row[]>

const SCHEMA = [
  `create table if not exists spaces (id text primary key, name text not null, rev bigint not null default 0, created_at timestamptz not null default now())`,
  `create table if not exists members (id text primary key, space text not null, email text not null unique, hash text not null, rescue text, role text not null, active boolean not null default true, created_at timestamptz not null default now())`,
  `alter table members add column if not exists google text unique`,
  `alter table members add column if not exists flux text unique`,
  `create table if not exists sessions (token text primary key, member text not null, expires_at timestamptz not null)`,
  `create table if not exists invites (token text primary key, space text not null, member text, created_by text not null, expires_at timestamptz not null, used_at timestamptz)`,
  `create table if not exists items (space text not null, id text not null, kind text not null, data jsonb not null, rev bigint not null, deleted boolean not null default false, by text not null, at bigint not null, primary key (space, id))`,
  `create index if not exists items_rev on items (space, rev)`,
  `create table if not exists files (id text primary key, space text not null, name text not null, type text not null, bytes bytea not null, by text not null, created_at timestamptz not null default now())`,
  `create table if not exists pushes (endpoint text primary key, member text not null, sub jsonb not null)`,
  `create table if not exists attempts (key text not null, at timestamptz not null default now())`,
  `create index if not exists attempts_key on attempts (key, at)`,
  `create table if not exists config (key text primary key, value jsonb not null)`,
]

/** L'adresse de la base, quel que soit le préfixe choisi dans Vercel. */
function address() {
  const e = process.env
  const other = Object.keys(e).find((k) => /_(DATABASE|POSTGRES)_URL$/.test(k) && /^postgres/.test(e[k] ?? ''))
  return e.DATABASE_URL || e.POSTGRES_URL || (other && e[other]) || null
}

let injected: Query | null = null
let ready: Promise<Query> | null = null

/** Base de remplacement pour le développement et les tests. */
export function poseBase(q: Query | null) {
  injected = q
  ready = null
}

export class NoDatabase extends Error {}

export function db(): Promise<Query> {
  ready ??= (async () => {
    let q = injected
    if (!q) {
      const url = address()
      if (!url) throw new NoDatabase()
      const sql = neon(url)
      q = (text, params = []) => sql.query(text, params as any[]) as Promise<Row[]>
    }
    // Deux démarrages simultanés peuvent se gêner sur « create if not exists » : on réessaie une fois.
    for (const s of SCHEMA) await q(s).catch(() => q!(s))
    return q
  })()
  ready.catch(() => (ready = null))
  return ready
}
