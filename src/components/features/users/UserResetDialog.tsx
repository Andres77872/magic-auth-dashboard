import { useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/common';
import { Input } from '@/components/ui/input';
import { useAuth, useToast, useUserActions } from '@/hooks';
import { ApiError } from '@/utils/error-handler';
import { formatDateTime } from '@/utils/formatters';
import type { User } from '@/types/auth.types';

const unconfirmed =
  'The reset request could not be confirmed. Check the user’s status before submitting another request.';

function failureMessage(error: unknown): string {
  if (!(error instanceof ApiError) || error.code === 'UNCONFIRMED')
    return unconfirmed;
  if (error.status === 403)
    return 'Only a root operator can request a password reset.';
  if (error.status === 404)
    return 'This user is inactive or no longer available.';
  if (error.status === 409)
    return 'The signed-in operator changed. Reopen the user profile and confirm again.';
  if (error.status === 429 || error.code === 'INT_7005') {
    return error.retryAfterSeconds
      ? `Wait ${error.retryAfterSeconds} seconds before requesting another reset.`
      : 'Too many requests. Wait before trying again.';
  }
  if (error.status === 400 || error.status === 422)
    return 'Check the selected account and the configured recovery address for this application.';
  if (error.status >= 500)
    return 'The recovery service or its link configuration is unavailable. The request could not be confirmed.';
  return unconfirmed;
}

export function UserResetDialog({
  target,
  onClose,
}: {
  target: User;
  onClose: () => void;
}): React.JSX.Element {
  const { user, reauthenticate } = useAuth();
  const actions = useUserActions();
  const { showToast } = useToast();
  const password = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<'confirm' | 'signIn' | 'repeat'>('confirm');
  const [error, setError] = useState<string | null>(null);
  const authenticating = step === 'signIn';

  const confirm = async (): Promise<void> => {
    if (lock.current || user?.user_type !== 'root' || !user.user_hash) return;
    lock.current = true;
    setLoading(true);
    setError(null);
    try {
      if (authenticating) {
        const value = password.current?.value;
        if (password.current) password.current.value = '';
        if (!value || !(await reauthenticate(value))) {
          setError(
            'Could not verify the current operator. Sign in again to continue.'
          );
          return;
        }
        setStep('repeat');
        return;
      }
      const response = await actions.resetPassword(
        target.user_hash,
        user.user_hash
      );
      const data = response?.reset_data;
      if (
        response?.success !== true ||
        response.user?.user_hash !== target.user_hash ||
        data?.delivery_status !== 'accepted' ||
        typeof data.has_delivery_target !== 'boolean'
      ) {
        showToast(unconfirmed, 'error');
      } else if (!data.has_delivery_target) {
        showToast(
          `${target.username} has no verified address available for delivery. No link was queued.`,
          'warning'
        );
      } else {
        const expires =
          typeof data.expires_at === 'string' &&
          /^\d{4}-\d{2}-\d{2}T/.test(data.expires_at)
            ? formatDateTime(data.expires_at, '')
            : '';
        showToast(
          `Reset request accepted for delivery to ${target.username}.${expires ? ` The link expires ${expires}.` : ''}`,
          'success'
        );
      }
      onClose();
    } catch (reason) {
      if (
        reason instanceof ApiError &&
        reason.status === 401 &&
        reason.code === 'AUTH_1008'
      ) {
        setStep('signIn');
      } else {
        showToast(failureMessage(reason), 'error');
        onClose();
      }
    } finally {
      lock.current = false;
      setLoading(false);
    }
  };

  return (
    <ConfirmDialog
      isOpen
      onClose={onClose}
      onConfirm={() => void confirm()}
      variant="info"
      title={authenticating ? 'Recent sign-in required' : 'Send password reset'}
      message={
        authenticating
          ? `Sign in again as ${user?.username} to continue. You will need to confirm the request for ${target.username} again.`
          : `Request a single-use link for ${target.username} at an eligible verified address? A new link may invalidate an earlier one. Their password stays unchanged until they use the link.`
      }
      confirmText={
        authenticating
          ? 'Sign in again'
          : step === 'repeat'
            ? 'Confirm and send link'
            : 'Send link'
      }
      isLoading={loading}
    >
      {authenticating && (
        <label className="grid gap-2 text-sm">
          Current operator password
          <Input
            type="password"
            ref={password}
            autoComplete="current-password"
            disabled={loading}
          />
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </ConfirmDialog>
  );
}
