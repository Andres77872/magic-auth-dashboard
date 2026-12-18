import { ROUTES } from '@/utils/routes';

/**
 * Query parameters of the audit log's activity tab that other pages may link
 * to: `?tab=activity&user=<id>&user_name=<label>`,
 * `&project=<id>&project_name=<label>` and `&days=<1|7|30|90|365>`. The ids
 * are the internal ids that `GET /admin/activity` filters on; the names only
 * label the filter chips.
 */
export const ACTIVITY_SCOPE_PARAMS = {
  user: { id: 'user', label: 'user_name' },
  project: { id: 'project', label: 'project_name' },
} as const;

/** Time range in days; absent or not a preset means the tab's default. */
export const ACTIVITY_DAYS_PARAM = 'days';

/** The audit log's activity tab, filtered to one user (internal id). */
export function userActivityLogUrl(
  userId: string,
  username: string,
  days?: number
): string {
  const params = new URLSearchParams({
    tab: 'activity',
    [ACTIVITY_SCOPE_PARAMS.user.id]: userId,
    [ACTIVITY_SCOPE_PARAMS.user.label]: username,
  });
  if (days !== undefined) params.set(ACTIVITY_DAYS_PARAM, String(days));
  return `${ROUTES.AUDIT}?${params.toString()}`;
}
