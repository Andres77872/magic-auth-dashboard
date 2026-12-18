import React from 'react';
import { Link } from 'react-router-dom';
import { CopyableId } from '@/components/common/CopyableId';
import { Skeleton } from '@/components/ui/skeleton';
import { groupRoutes } from '@/components/features/groups/group-routes';
import { formatDate, formatDateTime } from '@/utils/formatters';
import type { GroupScopeProject, ReachableProject } from '@/types/group.types';

/** Placeholder for a group details page while it loads. */
export function GroupDetailsSkeleton({
  statCount,
}: {
  statCount: number;
}): React.JSX.Element {
  return (
    <div aria-busy="true" aria-label="Loading group">
      <div className="mb-6 flex items-start gap-3">
        <Skeleton className="h-10 w-10 rounded-lg" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-6 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
      </div>
      <div className="mb-6 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        {Array.from({ length: statCount }).map((_, index) => (
          <Skeleton key={index} className="h-[92px] rounded-lg" />
        ))}
      </div>
      <Skeleton className="mb-4 h-8 w-80 max-w-full" />
      <Skeleton className="h-48 rounded-lg" />
    </div>
  );
}

/** Tinted tile used as the detail page's header icon. */
export function GroupIconTile({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-subtle text-primary-subtle-foreground [&_svg]:h-5 [&_svg]:w-5">
      {children}
    </span>
  );
}

/**
 * Identifier, project and creation date under the page title, plus the stored
 * name when the title is a label in its place.
 */
export function GroupFacts({
  groupHash,
  createdAt,
  project,
  storedName,
}: {
  groupHash: string;
  createdAt: string | null;
  /** The project the group belongs to (`scope_project`), when api.auth names one. */
  project?: GroupScopeProject | null;
  storedName?: string | null;
}): React.JSX.Element {
  return (
    <dl className="m-0 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
      {project && (
        <div className="flex items-center gap-2">
          <dt>Project</dt>
          <dd className="m-0">
            <Link
              to={groupRoutes.project(project.project_hash)}
              title={project.project_description ?? undefined}
              className="font-medium text-foreground underline-offset-2 hover:underline"
            >
              {project.project_name}
            </Link>
          </dd>
        </div>
      )}
      {storedName && (
        <div className="flex items-center gap-2">
          <dt>Stored name</dt>
          <dd className="m-0 font-mono text-foreground">{storedName}</dd>
        </div>
      )}
      <div className="flex items-center gap-2">
        <dt>ID</dt>
        <dd className="m-0">
          <CopyableId id={groupHash} label="Group ID" />
        </dd>
      </div>
      <div className="flex items-center gap-2">
        <dt>Created</dt>
        <dd className="m-0 text-foreground" title={formatDateTime(createdAt)}>
          {formatDate(createdAt)}
        </dd>
      </div>
    </dl>
  );
}

/** Projects a user group's members can sign in to through its project groups. */
export function ReachableProjects({
  projects,
}: {
  projects: ReachableProject[];
}): React.JSX.Element | null {
  if (projects.length === 0) return null;
  return (
    <section aria-labelledby="reachable-projects-heading" className="mb-6">
      <h2
        id="reachable-projects-heading"
        className="mb-2 text-[13px] font-semibold text-foreground"
      >
        Reachable projects
      </h2>
      <ul className="m-0 flex max-h-40 list-none flex-wrap gap-2 overflow-y-auto p-0">
        {projects.map((project) => (
          <li key={project.project_hash}>
            <Link
              to={groupRoutes.project(project.project_hash)}
              title={project.project_description ?? undefined}
              className="inline-flex rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground no-underline hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {project.project_name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
