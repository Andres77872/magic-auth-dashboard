import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { UserAccountPanel } from '../UserAccountPanel';
import { userService } from '@/services/user.service';
import type { User } from '@/types/auth.types';
import type { UserEmail } from '@/types/user.types';

vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ showToast: vi.fn() }),
  default: () => ({ showToast: vi.fn() }),
}));

const user = {
  user_hash: 'usr-1',
  username: 'ana',
  email: 'ana@example.com',
  user_type: 'consumer',
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
} as User;

function email(
  id: number,
  status: string,
  extra: Partial<UserEmail> = {}
): UserEmail {
  return {
    id,
    email_masked: `a${id}***@example.com`,
    status,
    is_primary: false,
    activated_at: null,
    ...extra,
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('UserAccountPanel sign-in emails', () => {
  it('labels each address by its status, not by activated_at', async () => {
    vi.spyOn(userService, 'getUserEmails').mockResolvedValue({
      success: true,
      user_hash: 'usr-1',
      emails: [
        // Removing or suppressing an address keeps its activated_at.
        email(1, 'removed', { activated_at: '2026-01-02T00:00:00Z' }),
        email(2, 'activated', {
          is_primary: true,
          activated_at: '2026-01-03T00:00:00Z',
        }),
        email(3, 'suppressed', { activated_at: '2026-01-04T00:00:00Z' }),
        email(4, 'pending'),
      ],
    });

    render(<UserAccountPanel user={user} />);

    const list = (await screen.findByText('Verified')).closest('ul');
    if (!list) throw new Error('email list not rendered');
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Verified'),
      expect.stringContaining('Pending'),
      expect.stringContaining('Removed'),
      expect.stringContaining('Suppressed'),
    ]);
    expect(screen.getAllByText('Verified')).toHaveLength(1);
    expect(within(rows[0]).getByText('Primary')).toBeInTheDocument();
    expect(rows[2]).toHaveAttribute('data-retired', 'true');
    expect(rows[3]).toHaveAttribute('data-retired', 'true');
    expect(rows[0]).not.toHaveAttribute('data-retired');
  });
});
