/**
 * Wording for a user's email and project reach, shared by lists and profiles.
 *
 * A user's `email` in api.auth (`v_users`) is the primary email once it is
 * verified: an account whose only address is still unverified has none, so
 * the fallback must not claim the account has no email at all.
 *
 * Root reaches every active project without any group
 * (`sp_get_user_accessible_projects`); everyone else reaches projects only
 * through their groups.
 */

import type { UserType } from '@/types/auth.types';

export const NO_VERIFIED_EMAIL = 'No verified email';

/** Shown where a list would name the projects a root user reaches. */
export const ALL_PROJECTS_LABEL = 'Every project';

export function emailOrFallback(email: string | null | undefined): string {
  return email || NO_VERIFIED_EMAIL;
}

/** Whether the user reaches every project without groups (root). */
export function reachesAllProjects(user: {
  user_type?: UserType | null;
}): boolean {
  return user.user_type === 'root';
}
