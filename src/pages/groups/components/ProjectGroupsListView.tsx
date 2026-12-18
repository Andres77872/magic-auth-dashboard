import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, FolderTree, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ActionsMenu } from '@/components/common/ActionsMenu';
import { DataView, type DataViewColumn } from '@/components/common/DataView';
import { ErrorState } from '@/components/common/ErrorState';
import { PageHeader } from '@/components/common/PageHeader';
import { TablePager } from '@/components/common/TablePager';
import { Button } from '@/components/ui/button';
import {
  DefaultGroupBadge,
  DefaultGroupsFilter,
  DeleteGroupDialog,
  GroupFormModal,
  NameCell,
  TimeCell,
  groupRoutes,
} from '@/components/features/groups';
import {
  useProjectGroupMutations,
  useProjectGroups,
} from '@/hooks/useProjectGroups';
import { useToast } from '@/hooks/useToast';
import { formatCount, formatNumber } from '@/utils/formatters';
import {
  projectGroupDescription,
  projectGroupLabel,
  storedNameHint,
} from '@/utils/group-display';
import { cn } from '@/lib/utils';
import type { GroupFormData, ProjectGroup } from '@/types/group.types';
import { groupListEmptyState } from './group-list-empty';

type Dialog =
  | { type: 'create' }
  | { type: 'edit'; group: ProjectGroup }
  | { type: 'delete'; group: ProjectGroup }
  | null;

/**
 * `/groups?tab=project-groups`: every project group, searched, filtered and
 * sorted on the server. The search also finds a project's default group by the
 * project's name, and "Name" sorts it under it.
 */
export function ProjectGroupsListView(): React.JSX.Element {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const list = useProjectGroups();
  const { createProjectGroup, updateProjectGroup, deleteProjectGroup } =
    useProjectGroupMutations();
  const [dialog, setDialog] = useState<Dialog>(null);
  const closeForm = (): void => setDialog(null);

  const handleCreate = async (data: GroupFormData): Promise<void> => {
    const group = await createProjectGroup(data);
    showToast(`Created project group ${group.group_name}.`, 'success');
    void navigate(groupRoutes.projectGroup(group.group_hash));
  };

  const handleEdit = async (
    group: ProjectGroup,
    data: GroupFormData
  ): Promise<void> => {
    const updated = await updateProjectGroup(group.group_hash, data);
    showToast(`Saved ${updated.group_name}.`, 'success');
    void list.refetch();
  };

  const handleDelete = async (group: ProjectGroup): Promise<void> => {
    await deleteProjectGroup(group.group_hash);
    showToast(`Deleted project group ${projectGroupLabel(group)}.`, 'success');
    setDialog(null);
    if (list.projectGroups.length === 1 && list.offset > 0) {
      list.setOffset(list.offset - list.limit);
    } else {
      void list.refetch();
    }
  };

  const columns: DataViewColumn<ProjectGroup>[] = [
    {
      key: 'group_name',
      header: 'Name',
      sortable: true,
      render: (_value, group) => {
        const label = projectGroupLabel(group);
        return (
          <NameCell
            to={groupRoutes.projectGroup(group.group_hash)}
            name={label}
            storedName={storedNameHint(label, group.group_name)}
            description={projectGroupDescription(group, group.description)}
            badges={<DefaultGroupBadge kind="project" group={group} />}
          />
        );
      },
    },
    {
      key: 'project_count',
      header: 'Projects',
      width: '110px',
      align: 'right',
      render: (_value, group) => (
        <span className="tabular-nums">
          {formatNumber(group.project_count)}
        </span>
      ),
    },
    {
      key: 'created_at',
      header: 'Created',
      sortable: true,
      width: '140px',
      hideOnMobile: true,
      render: (_value, group) => <TimeCell value={group.created_at} />,
    },
    {
      key: 'group_hash',
      header: 'Actions',
      width: '72px',
      align: 'right',
      render: (_value, group) => (
        <span data-no-row-click>
          <ActionsMenu
            ariaLabel={`Actions for ${projectGroupLabel(group)}`}
            items={[
              {
                key: 'view',
                label: 'View details',
                icon: <Eye />,
                onClick: () =>
                  void navigate(groupRoutes.projectGroup(group.group_hash)),
              },
              {
                key: 'edit',
                label: 'Edit',
                icon: <Pencil />,
                onClick: () => setDialog({ type: 'edit', group }),
              },
              {
                key: 'delete',
                label: 'Delete',
                icon: <Trash2 />,
                onClick: () => setDialog({ type: 'delete', group }),
                destructive: true,
              },
            ]}
          />
        </span>
      ),
    },
  ];

  const createButton = (
    variant: 'primary' | 'secondary'
  ): React.JSX.Element => (
    <Button
      variant={variant}
      size="md"
      leftIcon={<Plus aria-hidden="true" />}
      onClick={() => setDialog({ type: 'create' })}
    >
      Create project group
    </Button>
  );

  const narrowed = list.search !== '' || list.defaultGroups !== 'include';
  const empty = groupListEmptyState(
    'project',
    list.search,
    list.defaultGroups,
    'Every new project gets its own project group; you can also create shared ones.'
  );

  return (
    <>
      <PageHeader
        title="Project groups"
        subtitle={
          <>
            {list.total !== undefined &&
              !narrowed &&
              `${formatCount(list.total, 'group')} · `}
            Bundles of projects. Granting one to a{' '}
            <Link
              to={groupRoutes.userGroupList}
              className="text-foreground underline-offset-2 hover:underline"
            >
              user group
            </Link>{' '}
            lets its members sign in to every project inside.
          </>
        }
        actions={createButton('primary')}
      />

      {list.error && list.projectGroups.length === 0 ? (
        <ErrorState
          retryLabel="Try again"
          title="Project groups couldn't be loaded"
          message={list.error}
          onRetry={() => void list.refetch()}
          isRetrying={list.isRefreshing}
        />
      ) : (
        <>
          {list.error && (
            <p className="mb-2 text-xs text-destructive" role="alert">
              Couldn’t refresh the list: {list.error}
            </p>
          )}
          <DataView<ProjectGroup>
            data={list.projectGroups}
            columns={columns}
            keyExtractor={(group) => group.group_hash}
            onRowClick={(group) =>
              void navigate(groupRoutes.projectGroup(group.group_hash))
            }
            showSearch
            searchValue={list.searchInput}
            onSearchChange={list.setSearchInput}
            searchPlaceholder="Search by name, description or project"
            toolbarFilters={
              <DefaultGroupsFilter
                kind="project"
                value={list.defaultGroups}
                onChange={list.setDefaultGroups}
              />
            }
            onSort={(key, direction) => {
              if (key === 'group_name')
                list.setSort({ field: 'name', order: direction });
              else if (key === 'created_at')
                list.setSort({ field: key, order: direction });
            }}
            toolbarActions={
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0"
                onClick={() => void list.refetch()}
                disabled={list.isRefreshing}
                aria-label="Refresh project groups"
              >
                <RefreshCw
                  className={cn(list.isRefreshing && 'animate-spin')}
                  aria-hidden="true"
                />
              </Button>
            }
            isLoading={list.isLoading}
            skeletonRows={6}
            emptyIcon={<FolderTree className="h-8 w-8" />}
            emptyMessage={empty.message}
            emptyDescription={empty.description}
            emptyAction={
              empty.canCreateHere ? createButton('secondary') : undefined
            }
            caption="Project groups"
          />
          <TablePager
            offset={list.offset}
            limit={list.limit}
            pageCount={list.projectGroups.length}
            total={list.total}
            onOffsetChange={list.setOffset}
            onLimitChange={list.setLimit}
            itemLabel="project groups"
          />
        </>
      )}

      <GroupFormModal
        isOpen={dialog?.type === 'create' || dialog?.type === 'edit'}
        mode={dialog?.type === 'edit' ? 'edit' : 'create'}
        kind="project"
        group={dialog?.type === 'edit' ? dialog.group : null}
        onClose={closeForm}
        onSubmit={(data) =>
          dialog?.type === 'edit'
            ? handleEdit(dialog.group, data)
            : handleCreate(data)
        }
      />

      {dialog?.type === 'delete' && (
        <DeleteGroupDialog
          kind="project"
          groupName={dialog.group.group_name}
          label={projectGroupLabel(dialog.group)}
          count={dialog.group.project_count}
          onClose={() => setDialog(null)}
          onDelete={() => handleDelete(dialog.group)}
        />
      )}
    </>
  );
}

export default ProjectGroupsListView;
