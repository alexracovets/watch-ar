'use client';

import { ModelThumbnail } from '@/components/atoms/ModelThumbnail';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface OptionCardProps {
  title: string;
  image: string | null;
  selected: boolean;
  onSelect: () => void;
}

/** Selectable catalogue item: thumbnail + title. */
export function OptionCard({ title, image, selected, onSelect }: OptionCardProps) {
  return (
    <Card
      size="sm"
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        'cursor-pointer gap-2 px-2 pt-2 pb-2.5 text-center transition-shadow outline-none hover:ring-foreground/25 focus-visible:ring-2 focus-visible:ring-ring',
        selected && 'ring-2 ring-primary hover:ring-primary',
      )}
    >
      <ModelThumbnail src={image} alt={title} />
      <span className={cn('text-xs', selected ? 'text-foreground' : 'text-muted-foreground')}>{title}</span>
    </Card>
  );
}
