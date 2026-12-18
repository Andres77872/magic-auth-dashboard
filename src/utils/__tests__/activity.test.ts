import { describe, expect, it } from 'vitest';
import {
  getActivityCategory,
  getActivityLabel,
  getActivityTone,
} from '../activity';

describe('activity labels', () => {
  it.each([
    ['project_switched', 'Switched project'],
    ['project_switch_failed', 'Project switch refused'],
    ['api_key_created', 'API key created'],
    ['api_key_updated', 'API key updated'],
    ['api_key_revoked', 'API key revoked'],
    ['api_key_reactivated', 'API key reactivated'],
    ['api_key_expired', 'API key expired'],
    ['user_login_failed', 'Sign-in failed'],
  ])('labels %s as "%s" instead of the humanised code', (type, label) => {
    expect(getActivityLabel(type)).toBe(label);
  });

  it('still humanises a type it does not know yet', () => {
    expect(getActivityLabel('future_event_type')).toBe('Future event type');
  });
});

describe('activity categories', () => {
  it('files a project switch with sign-in events, not project changes', () => {
    expect(getActivityCategory('project_switched')).toBe('auth');
    expect(getActivityCategory('project_switch_failed')).toBe('auth');
    expect(getActivityCategory('project_update')).toBe('project');
  });

  it('files API key events with access, not system', () => {
    expect(getActivityCategory('api_key_created')).toBe('access');
    expect(getActivityCategory('api_key_revoked')).toBe('access');
  });

  it('files a failed sign-in with sign-in events', () => {
    expect(getActivityCategory('user_login_failed')).toBe('auth');
  });

  it('marks a refused switch as a warning', () => {
    expect(getActivityTone('project_switch_failed')).toBe('warning');
    expect(getActivityTone('project_switched')).toBe('default');
  });
});
