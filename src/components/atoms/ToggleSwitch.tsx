'use client';

import { Switch } from '@/components/ui/switch';

export interface ToggleSwitchProps {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  size?: 'sm' | 'default';
  'aria-label'?: string;
}

/** shadcn Switch bound to a boolean. */
export function ToggleSwitch(props: ToggleSwitchProps) {
  return <Switch {...props} />;
}
