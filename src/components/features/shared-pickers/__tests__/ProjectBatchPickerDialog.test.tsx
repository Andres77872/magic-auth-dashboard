import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProjectBatchPickerDialog } from '../ProjectBatchPickerDialog';
import type {
  ProjectListResponse,
  ProjectSummary,
} from '@/types/project.types';

const projectService = vi.hoisted(() => ({ getProjects: vi.fn() }));
vi.mock('@/services/project.service', () => ({ projectService }));

function project(hash: string, name: string, description = ''): ProjectSummary {
  return {
    project_hash: hash,
    project_name: name,
    project_description: description,
    access_level: 'admin_access',
    access_through: 'admin_access',
  };
}

function page(
  projects: ProjectSummary[],
  total = projects.length
): ProjectListResponse {
  return {
    success: true,
    user_access_level: 'admin',
    projects,
    pagination: {
      limit: 500,
      offset: 0,
      total,
      has_more: total > projects.length,
    },
  };
}

function renderDialog(): void {
  render(
    <ProjectBatchPickerDialog
      isOpen
      onClose={vi.fn()}
      title="Attach projects"
      description="Pick projects"
      excludeProjectHashes={['proj-x']}
      confirmLabel="Attach"
      resultLabels={{ done: 'Attached', conflict: 'Taken', error: 'Failed' }}
      emptyDescription="Nothing to attach"
      runForProject={vi.fn()}
      isConflict={() => false}
      onComplete={vi.fn()}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ProjectBatchPickerDialog', () => {
  it('lists projects by name and says how many matched beyond the first page', async () => {
    projectService.getProjects.mockResolvedValue(
      page([project('proj-a', 'Alpha'), project('proj-x', 'Excluded')], 740)
    );
    renderDialog();

    expect(await screen.findByText('Alpha')).toBeInTheDocument();
    expect(screen.queryByText('Excluded')).not.toBeInTheDocument();
    expect(projectService.getProjects).toHaveBeenCalledWith({
      limit: 500,
      search: undefined,
      sort_by: 'name',
    });
    expect(
      screen.getByText(/Showing the first 2 of 740 matching projects/)
    ).toBeInTheDocument();
  });

  it('filters by every word in the name, description or hash between requests', async () => {
    projectService.getProjects.mockResolvedValue(
      page([
        project('proj-a', 'Shop', 'Production storefront'),
        project('proj-b', 'Shop staging', 'Test copy'),
      ])
    );
    renderDialog();
    await screen.findByText('Shop staging');
    projectService.getProjects.mockReturnValue(new Promise(() => undefined));

    fireEvent.change(screen.getByLabelText('Search projects'), {
      target: { value: 'shop production' },
    });

    expect(screen.getByText('Shop')).toBeInTheDocument();
    expect(screen.queryByText('Shop staging')).not.toBeInTheDocument();
  });

  it('keeps the newest search when an older response arrives last', async () => {
    let resolveFirst: (value: ProjectListResponse) => void = () => undefined;
    projectService.getProjects
      .mockReturnValueOnce(
        new Promise<ProjectListResponse>((resolve) => {
          resolveFirst = resolve;
        })
      )
      .mockResolvedValueOnce(page([project('proj-b', 'Billing')]));
    renderDialog();
    // The first, unfiltered request is in flight before the operator types.
    await waitFor(() =>
      expect(projectService.getProjects).toHaveBeenCalledTimes(1)
    );

    fireEvent.change(screen.getByLabelText('Search projects'), {
      target: { value: 'billing' },
    });
    expect(await screen.findByText('Billing')).toBeInTheDocument();

    await act(async () => {
      resolveFirst(page([project('proj-a', 'Alpha')]));
      await Promise.resolve();
    });

    expect(projectService.getProjects).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Billing')).toBeInTheDocument();
    expect(screen.queryByText('Alpha')).not.toBeInTheDocument();
  });
});
