'use client';

import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';

export interface RangeSliderProps {
  id?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** restored on double-click */
  defaultValue?: number;
  onValueChange: (value: number) => void;
  className?: string;
  'aria-label'?: string;
}

/** Single-value shadcn Slider with a number API; double-click resets to the default. */
export function RangeSlider({ value, defaultValue, onValueChange, className, ...props }: RangeSliderProps) {
  return (
    <Slider
      {...props}
      value={[value]}
      onValueChange={([v]) => onValueChange(v)}
      onDoubleClick={defaultValue === undefined ? undefined : () => onValueChange(defaultValue)}
      className={cn('py-1.5', className)}
    />
  );
}
