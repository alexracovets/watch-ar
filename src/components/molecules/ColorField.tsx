'use client';

import { useId } from 'react';
import { ColorSwatch } from '@/components/atoms/ColorSwatch';
import { FieldLabel } from '@/components/atoms/FieldLabel';
import { Button } from '@/components/ui/button';

export interface ColorFieldProps {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  /** shows a reset button when set */
  onReset?: () => void;
}

export function ColorField({ label, value, onValueChange, onReset }: ColorFieldProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <FieldLabel htmlFor={id} className="flex-1">
        {label}
      </FieldLabel>
      {onReset && (
        <Button variant="ghost" size="xs" onClick={onReset}>
          Default
        </Button>
      )}
      <ColorSwatch id={id} value={value} onValueChange={onValueChange} aria-label={label} />
    </div>
  );
}
