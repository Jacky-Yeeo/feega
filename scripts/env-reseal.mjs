import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const TABLE = 'cloud_project_env';
const PAGE = 1000;
const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = 'v2';
const SEPARATOR = ':';
const ENCODING = 'base64';
const KEY_ID = /^[a-z0-9_-]{1,16}$/;
const APPLY_FLAG = '--apply';

export function ringOf(text) {
  if (!text) {
    throw new Error('CLOUD_ENV_KEYS is not set');
  }

  return text.split(',').map((entry) => {
    const at = entry.indexOf(SEPARATOR);
    const id = entry.slice(0, at);
    const key = entry.slice(at + 1);
    if (at < 0 || !KEY_ID.test(id) || Buffer.from(key, ENCODING).length !== KEY_BYTES) {
      throw new Error('CLOUD_ENV_KEYS is not id:base64 pairs of 32 bytes');
    }

    return { id, key };
  });
}

const aadOf = (projectId, name) => Buffer.from(`${projectId}${SEPARATOR}${name}`);

function open(ring, row) {
  const [version, id, iv, tag, body] = row.value_ciphertext.split(SEPARATOR);
  const key = ring.find((one) => one.id === id)?.key;
  if (version !== VERSION || !key || iv === undefined || tag === undefined || body === undefined) {
    throw new Error('unreadable');
  }

  const decipher = createDecipheriv(ALGORITHM, Buffer.from(key, ENCODING), Buffer.from(iv, ENCODING), { authTagLength: TAG_BYTES });
  decipher.setAAD(aadOf(row.project_id, row.key));
  decipher.setAuthTag(Buffer.from(tag, ENCODING));

  return Buffer.concat([decipher.update(Buffer.from(body, ENCODING)), decipher.final()]).toString('utf8');
}

function seal(first, row, plaintext) {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, Buffer.from(first.key, ENCODING), iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(aadOf(row.project_id, row.key));
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);

  return [VERSION, first.id, iv.toString(ENCODING), cipher.getAuthTag().toString(ENCODING), body.toString(ENCODING)].join(SEPARATOR);
}

export function resealRows(rows, ring) {
  const counts = { total: rows.length, current: 0, resealed: 0, unreadable: 0 };
  const updates = [];

  for (const row of rows) {
    if (row.value_ciphertext.split(SEPARATOR)[1] === ring[0].id) {
      counts.current += 1;
      continue;
    }

    try {
      updates.push({ ...row, value_ciphertext: seal(ring[0], row, open(ring, row)) });
      counts.resealed += 1;
    } catch {
      counts.unreadable += 1;
    }
  }

  return { updates, counts };
}

export const summaryLine = (counts, mode) => `env-reseal (${mode}): ${counts.total} rows, ${counts.current} already current, ${counts.resealed} to reseal, ${counts.unreadable} unreadable`;

export async function resealAll(db, ring, { apply }) {
  const { data, error } = await db.from(TABLE).select('project_id, key, value_ciphertext').limit(PAGE);
  if (error) {
    throw new Error('env-reseal: read failed');
  }

  const rows = data ?? [];
  const { updates, counts } = resealRows(rows, ring);
  if (!apply) {
    return counts;
  }

  for (const row of updates) {
    const old = rows.find((one) => one.project_id === row.project_id && one.key === row.key);
    const { error: failed } = await db.from(TABLE).update({ value_ciphertext: row.value_ciphertext }).eq('project_id', row.project_id).eq('key', row.key).eq('value_ciphertext', old.value_ciphertext);
    if (failed) {
      throw new Error('env-reseal: write failed');
    }
  }

  return counts;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const apply = process.argv.includes(APPLY_FLAG);
  const db = createClient(process.env.PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const counts = await resealAll(db, ringOf(process.env.CLOUD_ENV_KEYS), { apply });
  console.log(summaryLine(counts, apply ? 'applied' : 'dry run'));
  if (counts.total >= PAGE) {
    console.log(`env-reseal: page limit of ${PAGE} rows reached, run again`);
  }
}
