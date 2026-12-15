'use client';

import { useId } from 'react';
import { FieldLabel } from '@/components/atoms/FieldLabel';
import { RangeSlider } from '@/components/atoms/RangeSlider';
import { ValueBadge } from '@/components/atoms/ValueBadge';
import type { RangeControl } from '@/config/controls';

export interface SliderFieldProps {
  control: RangeControl;
  value: number;
  onValueChange: (value: number) => void;
}

/** Label + live value + slider, generated from a RangeControl definition. */
export function SliderField({ control, value, onValueChange }: SliderFieldProps) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id}>{control.label}</FieldLabel>
        <ValueBadge>{control.format(value)}</ValueBadge>
      </div>
      <RangeSlider
        id={id}
        value={value}
        min={control.min}
        max={control.max}
        step={control.step}
        defaultValue={control.default}
        onValueChange={onValueChange}
        aria-label={control.label}
      />
    </div>
  );
}
