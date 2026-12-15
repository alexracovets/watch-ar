'use client';

import { useId } from 'react';
import { FieldLabel } from '@/components/atoms/FieldLabel';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

export interface SelectFieldProps<T extends string> {
  label: string;
  /** keep the label for screen readers only (compact toolbars) */
  hideLabel?: boolean;
  value: T | undefined;
  options: SelectOption<T>[];
  placeholder?: string;
  onValueChange: (value: T) => void;
  className?: string;
}

export function SelectField<T extends string>({
  label,
  hideLabel,
  value,
  options,
  placeholder,
  onValueChange,
  className,
}: SelectFieldProps<T>) {
  const id = useId();
  return (
    <div className={cn('grid gap-2', className)}>
      <FieldLabel htmlFor={id} className={cn(hideLabel && 'sr-only')}>
        {label}
      </FieldLabel>
      <Select value={value} onValueChange={(v) => onValueChange(v as T)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
