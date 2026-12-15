'use client';

import { SliderField } from '@/components/molecules/SliderField';
import type { RangeControl } from '@/config/controls';

export interface RangeFieldsProps<K extends string> {
  controls: Record<K, RangeControl>;
  /** may hold other settings too; only the control keys are read */
  values: Record<NoInfer<K>, number>;
  onChange: (key: NoInfer<K>, value: number) => void;
}

/** A slider field for every control in a definition map. */
export function RangeFields<K extends string>({ controls, values, onChange }: RangeFieldsProps<K>) {
  return (Object.keys(controls) as K[]).map((key) => (
    <SliderField key={key} control={controls[key]} value={values[key]} onValueChange={(v) => onChange(key, v)} />
  ));
}
