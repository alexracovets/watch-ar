'use client';

import { useId } from 'react';
import { FieldLabel } from '@/components/atoms/FieldLabel';
import { ToggleSwitch } from '@/components/atoms/ToggleSwitch';
import { cn } from '@/lib/utils';

export interface SwitchFieldProps {
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  className?: string;
}

/** Switch with its label (and optional hint), the whole row clickable. */
export function SwitchField({ label, description, checked, onCheckedChange, className }: SwitchFieldProps) {
  const id = useId();
  return (
    <div className={cn('flex items-start justify-between gap-3', className)}>
      <div className="grid gap-0.5">
        <FieldLabel htmlFor={id} className="text-foreground">
          {label}
        </FieldLabel>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <ToggleSwitch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}
