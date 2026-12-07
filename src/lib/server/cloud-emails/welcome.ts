import type { User } from '@supabase/supabase-js';
import { namesFromAuth } from '$lib/onboarding/provider-name';
import { sendOnce } from './send-once';
import { EmailKind, renderEmail } from './templates';

export async function sendWelcome(user: User): Promise<void> {
  if (!user.email) {
    return;
  }

  const to = user.email;
  const { first } = namesFromAuth(user);

  await sendOnce(user.id, EmailKind.Welcome, user.id, async () => ({ to, ...renderEmail(EmailKind.Welcome, { name: first || undefined }) }));
}
