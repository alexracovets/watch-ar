'use client';

import { Button } from '@/components/ui/button';

export interface ColorSwatchProps {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  'aria-label'?: string;
}

/** Outline icon button showing a colour; opens the native colour picker. */
export function ColorSwatch({ id, value, onValueChange, ...aria }: ColorSwatchProps) {
  return (
    <Button variant="outline" size="icon" asChild>
      <label htmlFor={id} className="relative cursor-pointer">
        <span className="size-4 rounded-sm ring-1 ring-foreground/20" style={{ background: value }} />
        <input
          id={id}
          type="color"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          className="sr-only"
          {...aria}
        />
      </label>
    </Button>
  );
}
