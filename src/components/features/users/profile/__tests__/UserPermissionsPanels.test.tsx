import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UserPermissionsPanels } from '../UserPermissionsPanels';
import { globalRolesService } from '@/services/global-roles.service';
import { permissionAssignmentsService } from '@/services/permission-assignments.service';
import type { User } from '@/types/auth.types';
import type {
  GlobalPermissionGroup,
  GlobalRole,
} from '@/types/global-roles.types';

vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ showToast: vi.fn() }),
  default: () => ({ showToast: vi.fn() }),
}));

function role(hash: string, name: string, description: string): GlobalRole {
  return {
    id: hash,
    role_hash: hash,
    role_name: name.toLowerCase(),
    role_display_name: name,
    role_description: description,
    role_priority: 0,
    is_system_role: false,
  };
}

const support = role('R-1', 'Support', 'Answers customer tickets');
const billing = role('R-2', 'Billing', 'Reads invoices and plans');
const billingRead: GlobalPermissionGroup = {
  id: 'gpg-1',
  group_hash: 'GPG-1',
  group_name: 'billing_read',
  group_display_name: 'Billing read',
  group_description: 'View invoices, plans and payment status',
  group_category: 'billing',
};
const user = {
  user_hash: 'usr-1',
  username: 'ana',
  email: 'ana@example.com',
  user_type: 'consumer',
} as User;

beforeAll(() => {
  // jsdom lacks what Radix Select calls while it opens.
  Object.assign(Element.prototype, {
    hasPointerCapture: () => false,
    releasePointerCapture: () => undefined,
    scrollIntoView: () => undefined,
  });
});

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(globalRolesService, 'getUserRole').mockResolvedValue(support);
  vi.spyOn(globalRolesService, 'getRoles').mockResolvedValue([
    support,
    billing,
  ]);
  vi.spyOn(globalRolesService, 'getPermissionGroups').mockResolvedValue([
    billingRead,
  ]);
  vi.spyOn(
    permissionAssignmentsService,
    'getUserDirectPermissionGroups'
  ).mockResolvedValue([]);
});

function renderPanels(): void {
  render(
    <MemoryRouter>
      <UserPermissionsPanels user={user} canManage />
    </MemoryRouter>
  );
}

async function choose(trigger: HTMLElement, option: string): Promise<void> {
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('option', { name: option }));
}

describe('UserPermissionsPanels', () => {
  it('describes the role being chosen', async () => {
    renderPanels();

    fireEvent.click(await screen.findByRole('button', { name: 'Change role' }));
    await waitFor(() =>
      expect(screen.getByText('Answers customer tickets')).toBeInTheDocument()
    );

    await choose(
      screen.getByRole('combobox', { name: 'Global role' }),
      'Billing'
    );
    expect(
      await screen.findByText('Reads invoices and plans')
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Answers customer tickets')
    ).not.toBeInTheDocument();
  });

  it('describes the permission group being assigned', async () => {
    renderPanels();

    fireEvent.click(await screen.findByRole('button', { name: 'Assign' }));
    const trigger = await screen.findByRole('combobox', {
      name: 'Permission group',
    });
    await waitFor(() => expect(trigger).not.toHaveAttribute('data-disabled'));
    await choose(trigger, 'Billing read');

    expect(
      await screen.findByText('View invoices, plans and payment status')
    ).toBeInTheDocument();
  });
});
