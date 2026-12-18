import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link2Off, Plus, UsersRound } from 'lucide-react';
import { DataView, type DataViewColumn } from '@/components/common/DataView';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { ErrorState } from '@/components/common/ErrorState';
import { TablePager } from '@/components/common/TablePager';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/useToast';
import type { UseUserGroupsWithAccessReturn } from '@/hooks/useUserGroupsWithAccess';
import { isProjectAdminGroupName } from '@/utils/default-groups';
import { formatCount, formatNumber } from '@/utils/formatters';
import {
  isProjectDefaultUserGroup,
  matchesDefaultGroupsFilter,
  matchesGroupSearch,
  storedNameHint,
  userGroupLabel,
} from '@/utils/group-display';
import type {
  DefaultGroupsFilter as DefaultGroupsValue,
  GroupBatchResult,
  UserGroupWithAccess,
} from '@/types/group.types';
import { AdminGroupBadge, DefaultGroupBadge } from './GroupBadges';
import { DefaultGroupsFilter } from './DefaultGroupsFilter';
import { GrantUserGroupsModal } from './GrantUserGroupsModal';
import { GroupSectionHeader } from './GroupSectionHeader';
import { NameCell, TimeCell } from './GroupCells';
import { groupRoutes } from './group-routes';

export interface ProjectGroupUserGroupsTabProps {
  projectGroupName: string;
  /** From `useUserGroupsWithAccess` (owned by the page so it can show the count). */
  access: UseUserGroupsWithAccessReturn;
  /** Root may change `admin_…` user groups; others get 403 from the backend. */
  canManageAdminGroups: boolean;
}

/** Rows per page of the tab; the list itself is loaded once. */
const USER_GROUPS_WITH_ACCESS_PAGE_SIZE = 25;

/**
 * User groups granted a project group, with grant and revoke. The list comes
 * in one request (display order), so search, filter and pages work in the
 * browser, matching words as the group lists do.
 */
export function ProjectGroupUserGroupsTab({
  projectGroupName,
  access,
  canManageAdminGroups,
}: ProjectGroupUserGroupsTabProps): React.JSX.Element {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [isGranting, setIsGranting] = useState(false);
  const [toRevoke, setToRevoke] = useState<UserGroupWithAccess | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [defaultGroups, setDefaultGroups] =
    useState<DefaultGroupsValue>('include');
  const [limit, setLimit] = useState(USER_GROUPS_WITH_ACCESS_PAGE_SIZE);
  const search = searchInput.trim();
  // The offset belongs to the search and filter it was chosen for.
  const view = `${search}\u0000${defaultGroups}`;
  const [page, setPage] = useState({ view, offset: 0 });

  const matching = useMemo(
    () =>
      access.userGroups.filter(
        (group) =>
          matchesDefaultGroupsFilter(
            isProjectDefaultUserGroup(group),
            defaultGroups
          ) && matchesGroupSearch(group, search, userGroupLabel(group))
      ),
    [access.userGroups, search, defaultGroups]
  );
  const lastPageOffset =
    Math.max(0, Math.ceil(matching.length / limit) - 1) * limit;
  const offset = Math.min(page.view === view ? page.offset : 0, lastPageOffset);
  const rows = matching.slice(offset, offset + limit);
  const narrowed = search !== '' || defaultGroups !== 'include';

  const canChange = (group: UserGroupWithAccess): boolean =>
    canManageAdminGroups || !isProjectAdminGroupName(group.group_name);

  const handleGranted = (result: GroupBatchResult): void => {
    const granted = result.succeeded.length;
    showToast(
      result.failures.length > 0
        ? `Granted to ${formatNumber(granted)} of ${formatCount(granted + result.failures.length, 'user group')}; ${formatNumber(result.failures.length)} failed.`
        : `Granted ${projectGroupName} to ${formatCount(granted, 'user group')}.`,
      result.failures.length > 0 ? 'warning' : 'success'
    );
    void access.refetch();
  };

  const handleRevoke = async (group: UserGroupWithAccess): Promise<void> => {
    setIsRevoking(true);
    try {
      await access.revoke(group.group_hash);
      showToast(
        `Revoked ${projectGroupName} from ${userGroupLabel(group)}.`,
        'success'
      );
      setToRevoke(null);
      void access.refetch();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Access could not be revoked.',
        'error'
      );
    } finally {
      setIsRevoking(false);
    }
  };

  const columns: DataViewColumn<UserGroupWithAccess>[] = [
    {
      key: 'group_name',
      header: 'User group',
      render: (_value, group) => {
        const label = userGroupLabel(group);
        return (
          <NameCell
            to={groupRoutes.userGroup(group.group_hash)}
            name={label}
            storedName={storedNameHint(label, group.group_name)}
            description={group.description}
            badges={
              <>
                <DefaultGroupBadge kind="user" group={group} />
                {!canManageAdminGroups && (
                  <AdminGroupBadge name={group.group_name} canManage={false} />
                )}
              </>
            }
          />
        );
      },
    },
    {
      key: 'member_count',
      header: 'Members',
      width: '110px',
      align: 'right',
      render: (_value, group) => (
        <span className="tabular-nums">{formatNumber(group.member_count)}</span>
      ),
    },
    {
      key: 'granted_at',
      header: 'Granted',
      width: '140px',
      hideOnMobile: true,
      render: (_value, group) => <TimeCell value={group.granted_at} />,
    },
    {
      key: 'group_hash',
      header: 'Actions',
      width: '72px',
      align: 'right',
      render: (_value, group) => (
        <span data-no-row-click>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => setToRevoke(group)}
            disabled={!canChange(group)}
            aria-label={`Revoke ${projectGroupName} from ${userGroupLabel(group)}`}
            title={
              canChange(group)
                ? 'Revoke access'
                : 'Only root users can change admin_ groups'
            }
          >
            <Link2Off aria-hidden="true" />
          </Button>
        </span>
      ),
    },
  ];

  const grantButton = (variant: 'primary' | 'secondary'): React.JSX.Element => (
    <Button
      variant={variant}
      size="md"
      leftIcon={<Plus aria-hidden="true" />}
      onClick={() => setIsGranting(true)}
    >
      Grant to user groups
    </Button>
  );

  return (
    <section aria-label="User groups">
      <GroupSectionHeader
        title="User groups with access"
        description="Members of these user groups can sign in to every project in this project group."
        actions={grantButton('primary')}
      />

      {access.total > access.userGroups.length && (
        <p className="mb-2 text-xs text-muted-foreground" role="status">
          Showing the first {formatNumber(access.userGroups.length)} of{' '}
          {formatCount(access.total, 'user group')} by name. Search and filters
          apply to these.
        </p>
      )}

      {access.uncheckedCount > 0 && (
        <p className="mb-2 text-xs text-warning" role="status">
          {formatCount(access.uncheckedCount, 'user group')} couldn’t be
          checked, so this list may be incomplete.{' '}
          <button
            type="button"
            className="rounded-sm font-medium underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => void access.refetch()}
          >
            Check again
          </button>
        </p>
      )}

      {access.error && access.userGroups.length === 0 && !access.isLoading ? (
        <ErrorState
          retryLabel="Try again"
          title="User groups couldn't be loaded"
          message={access.error}
          onRetry={() => void access.refetch()}
          isRetrying={access.isRefreshing}
          variant="inline"
          size="sm"
        />
      ) : (
        <>
          <DataView<UserGroupWithAccess>
            data={rows}
            columns={columns}
            keyExtractor={(group) => group.group_hash}
            onRowClick={(group) =>
              void navigate(groupRoutes.userGroup(group.group_hash))
            }
            showSearch
            searchValue={searchInput}
            onSearchChange={setSearchInput}
            searchPlaceholder="Search by name, description or project"
            toolbarFilters={
              <DefaultGroupsFilter
                kind="user"
                value={defaultGroups}
                onChange={setDefaultGroups}
              />
            }
            isLoading={access.isLoading}
            skeletonRows={3}
            emptyIcon={<UsersRound className="h-8 w-8" />}
            emptyMessage={
              !narrowed
                ? 'No user groups have access'
                : search
                  ? `No user groups with access match “${search}”`
                  : defaultGroups === 'only'
                    ? 'No project default groups have access'
                    : 'No custom user groups have access'
            }
            emptyDescription={
              !narrowed
                ? 'Grant this project group to user groups so their members can sign in to its projects.'
                : search
                  ? 'Every word must appear in a group’s name, its description or its project’s name.'
                  : 'Choose “All” to see every user group with access.'
            }
            emptyAction={narrowed ? undefined : grantButton('secondary')}
            caption={`User groups granted ${projectGroupName}`}
          />
          <TablePager
            offset={offset}
            limit={limit}
            pageCount={rows.length}
            total={matching.length}
            onOffsetChange={(next) => setPage({ view, offset: next })}
            onLimitChange={(next) => {
              setLimit(next);
              setPage({ view, offset: 0 });
            }}
            itemLabel="user groups"
          />
        </>
      )}

      {isGranting && (
        <GrantUserGroupsModal
          projectGroupName={projectGroupName}
          grantedHashes={access.userGroups.map((group) => group.group_hash)}
          canManageAdminGroups={canManageAdminGroups}
          onClose={() => setIsGranting(false)}
          onGrant={access.grant}
          onGranted={handleGranted}
        />
      )}

      <ConfirmDialog
        isOpen={toRevoke !== null}
        onClose={() => setToRevoke(null)}
        onConfirm={() => {
          if (toRevoke) void handleRevoke(toRevoke);
        }}
        title="Revoke access"
        message={
          toRevoke ? (
            <>
              Members of{' '}
              <strong className="text-foreground">
                {userGroupLabel(toRevoke)}
              </strong>{' '}
              lose access to the projects in {projectGroupName} unless another
              grant covers them. Their sessions for those projects are signed
              out.
            </>
          ) : (
            ''
          )
        }
        confirmText="Revoke access"
        variant="danger"
        isLoading={isRevoking}
      />
    </section>
  );
}

export default ProjectGroupUserGroupsTab;
