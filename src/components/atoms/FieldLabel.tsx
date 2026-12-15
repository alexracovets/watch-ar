import type { ComponentProps } from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** Muted form label used by every settings field. */
export function FieldLabel({ className, ...props }: ComponentProps<typeof Label>) {
  return <Label className={cn('text-muted-foreground font-normal', className)} {...props} />;
}
