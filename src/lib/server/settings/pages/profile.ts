import { fail } from '@sveltejs/kit';
import { dbOAuthStore } from '$lib/server/mcp/oauth-db';
import { connectedAppsOf, revokeConnectedApp } from '$lib/server/mcp/connected-apps';
import type { SettingsActions, SettingsEvent } from '../event';
import type { Db } from '$lib/server/db/client';
import { removeProfileAvatar, updateProfile, uploadProfileAvatar } from '../profile-actions';
import { ensureProfile } from '$lib/server/repos/profiles';
import { deleteAccountAction } from '$lib/server/account/account-server';

type Names = { firstName: string; lastName: string };

function splitName(full: string | null | undefined): Names {
  const parts = (full ?? '').trim().split(/\s+/).filter(Boolean);

  return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') };
}

const chosenNames = (profile: { firstName: string | null; lastName: string | null; name: string | null }): Names =>
  profile.firstName || profile.lastName ? { firstName: profile.firstName ?? '', lastName: profile.lastName ?? '' } : splitName(profile.name);

export const load = async ({ locals }: SettingsEvent) => {
  const { user } = await locals.safeGetSession();
  if (!user) {
    return { firstName: '', lastName: '', email: null, avatarUrl: null, hasCustomAvatar: false, connectedApps: [] };
  }

  const profile = await ensureProfile(locals.supabase as Db, user);

  return {
    ...chosenNames(profile),
    email: profile.email,
    avatarUrl: profile.picture,
    hasCustomAvatar: profile.uploadedAvatarUrl !== null,
    connectedApps: await connectedAppsOf(dbOAuthStore, user.id)
  };
};

const UNAUTHORIZED = 401;

async function revokeApp({ locals, request }: Parameters<NonNullable<SettingsActions[string]>>[0]) {
  const { user } = await locals.safeGetSession();
  if (!user) {
    return fail(UNAUTHORIZED, { error: 'unauthorized' });
  }

  await revokeConnectedApp(dbOAuthStore, user.id, String((await request.formData()).get('clientId') ?? ''));

  return { appRevoked: true };
}

export const actions: SettingsActions = {
  revokeApp,
  updateProfile,
  uploadProfileAvatar,
  removeProfileAvatar,
  deleteAccount: deleteAccountAction
};
