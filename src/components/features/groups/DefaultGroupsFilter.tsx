import React from 'react';
import { TabNavigation } from '@/components/common/TabNavigation';
import type { DefaultGroupsFilter as DefaultGroupsValue } from '@/types/group.types';
import type { GroupKind } from './GroupBadges';

const OPTIONS: Array<{ id: DefaultGroupsValue; label: string }> = [
  { id: 'include', label: 'All' },
  { id: 'exclude', label: 'Custom' },
  { id: 'only', label: 'Project defaults' },
];

export interface DefaultGroupsFilterProps {
  kind: GroupKind;
  value: DefaultGroupsValue;
  onChange: (value: DefaultGroupsValue) => void;
}

/**
 * Shows every group, only the ones operators created ("Custom") or only the
 * ones api.auth creates with each project ("Project defaults").
 */
export function DefaultGroupsFilter({
  kind,
  value,
  onChange,
}: DefaultGroupsFilterProps): React.JSX.Element {
  return (
    <TabNavigation
      variant="segmented"
      size="sm"
      ariaLabel={
        kind === 'user'
          ? 'Show user groups by origin'
          : 'Show project groups by origin'
      }
      activeTab={value}
      onChange={(id) => {
        const option = OPTIONS.find((candidate) => candidate.id === id);
        if (option) onChange(option.id);
      }}
      tabs={OPTIONS}
    />
  );
}

export default DefaultGroupsFilter;
