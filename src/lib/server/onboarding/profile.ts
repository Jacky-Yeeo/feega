import type { SupabaseClient } from '@supabase/supabase-js';
import type { Db } from '$lib/server/db/client';
import { answersOf, isAudience, isRole, type Answers } from '$lib/onboarding/profile';
import { ProductEvent, track } from '$lib/server/product-events/track';

export enum SaveAnswers {
  Saved = 'saved',
  Invalid = 'invalid',
  Unavailable = 'unavailable'
}

type Actor = { userId: string; orgId: string };

type Tracker = typeof track;

const loose = (db: Db) => db as unknown as SupabaseClient;

const stamp = () => ({ onboarding_profile_at: new Date().toISOString() });

export async function profilePending(db: Db, userId: string): Promise<boolean> {
  const { data } = await loose(db).from('profiles').select('onboarding_profile_at').eq('id', userId).maybeSingle();

  return data?.onboarding_profile_at === null;
}

export async function readAnswers(db: Db, userId: string): Promise<Answers | null> {
  const { data } = await loose(db).from('profiles').select('work_role, audience, role_other').eq('id', userId).maybeSingle();

  if (!isRole(data?.work_role) || !isAudience(data?.audience)) {
    return null;
  }

  return { role: data.work_role, audience: data.audience, roleOther: data.role_other ?? null };
}

export async function saveAnswers(db: Db, actor: Actor, input: { role?: unknown; audience?: unknown; other?: unknown }, record: Tracker = track): Promise<SaveAnswers> {
  const answers = answersOf(input);
  if (!answers) {
    return SaveAnswers.Invalid;
  }

  await record(ProductEvent.ProfileAnswered, actor, { role: answers.role, audience: answers.audience });

  const { error } = await loose(db)
    .from('profiles')
    .update({ work_role: answers.role, audience: answers.audience, role_other: answers.roleOther, ...stamp() })
    .eq('id', actor.userId);

  if (error) {
    console.warn('[onboarding] profile answers not saved', error.message);
    return SaveAnswers.Unavailable;
  }

  return SaveAnswers.Saved;
}

export async function skipProfile(db: Db, actor: Actor, record: Tracker = track): Promise<void> {
  await record(ProductEvent.ProfileSkipped, actor, {});

  const { error } = await loose(db).from('profiles').update(stamp()).eq('id', actor.userId);

  if (error) {
    console.warn('[onboarding] profile skip not saved', error.message);
  }
}
