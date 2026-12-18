import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AddToProjectGroupsDialog } from '../AddToProjectGroupsDialog';
import type { ProjectGroup } from '@/types/group.types';

const service = vi.hoisted(() => ({ listProjectGroups: vi.fn() }));
vi.mock('@/services/project-group.service', () => ({
  projectGroupService: service,
}));

function group(hash: string, name: string): ProjectGroup {
  return {
    group_hash: hash,
    group_name: name,
    description: null,
    project_count: 1,
    created_at: null,
  };
}

function deferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function renderDialog(): void {
  render(
    <MemoryRouter>
      <AddToProjectGroupsDialog
        open
        onOpenChange={vi.fn()}
        projectName="CRM"
        assignedGroupHashes={['PG-1']}
        onAdd={vi.fn().mockResolvedValue(undefined)}
        isAdding={false}
      />
    </MemoryRouter>
  );
}

function searchFor(text: string): void {
  fireEvent.change(screen.getByRole('searchbox', { name: /project groups/ }), {
    target: { value: text },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('AddToProjectGroupsDialog', () => {
  it('loads the first 100 by name and says when more exist', async () => {
    service.listProjectGroups.mockResolvedValue({
      projectGroups: [group('PG-1', 'default_crm'), group('PG-2', 'Partners')],
      total: 340,
    });
    renderDialog();

    expect(await screen.findByLabelText(/Partners/)).toBeInTheDocument();
    expect(service.listProjectGroups).toHaveBeenCalledWith({
      limit: 100,
      offset: 0,
      search: undefined,
      sort_by: 'name',
    });
    // The project's own group is not offered.
    expect(screen.queryByText('default_crm')).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'Showing the first 2 of 340 project groups. Search to find others.'
      )
    ).toBeInTheDocument();
  });

  it('searches on the server and keeps only the latest answer', async () => {
    service.listProjectGroups.mockResolvedValueOnce({
      projectGroups: [group('PG-2', 'Partners')],
      total: 1,
    });
    renderDialog();
    expect(await screen.findByLabelText(/Partners/)).toBeInTheDocument();
    expect(screen.queryByText(/Showing the first/)).not.toBeInTheDocument();

    const slow = deferred<{ projectGroups: ProjectGroup[]; total: number }>();
    const fast = deferred<{ projectGroups: ProjectGroup[]; total: number }>();
    service.listProjectGroups
      .mockReturnValueOnce(slow.promise)
      .mockReturnValueOnce(fast.promise);

    searchFor('pay');
    await waitFor(() =>
      expect(service.listProjectGroups).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'pay', limit: 100, sort_by: 'name' })
      )
    );
    searchFor('pays');
    await waitFor(() =>
      expect(service.listProjectGroups).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'pays' })
      )
    );

    fast.resolve({ projectGroups: [group('PG-4', 'Payslips')], total: 120 });
    expect(await screen.findByLabelText(/Payslips/)).toBeInTheDocument();
    slow.resolve({ projectGroups: [group('PG-3', 'Payments')], total: 1 });

    await waitFor(() =>
      expect(
        screen.getByText(
          'Showing the first 1 of 120 matching project groups. Search to find others.'
        )
      ).toBeInTheDocument()
    );
    expect(screen.queryByText('Payments')).not.toBeInTheDocument();
  });

  it('says when nothing matches the search', async () => {
    service.listProjectGroups.mockResolvedValue({
      projectGroups: [],
      total: 0,
    });
    renderDialog();
    expect(
      await screen.findByText('No project groups exist yet.')
    ).toBeInTheDocument();

    searchFor('zzz');

    expect(
      await screen.findByText('No project groups match this search.')
    ).toBeInTheDocument();
  });
});
