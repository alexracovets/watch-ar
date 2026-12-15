'use client';

import type { ComponentProps, ReactNode } from 'react';
import { ShortcutKey } from '@/components/atoms/ShortcutKey';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export interface HintButtonProps extends ComponentProps<typeof Button> {
  hint: ReactNode;
  /** keyboard shortcut shown in the tooltip */
  shortcut?: string;
}

/** Button with a tooltip that explains it and names its shortcut. */
export function HintButton({ hint, shortcut, ...props }: HintButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button {...props} />
      </TooltipTrigger>
      <TooltipContent className="flex items-center gap-2">
        {hint}
        {shortcut && <ShortcutKey>{shortcut}</ShortcutKey>}
      </TooltipContent>
    </Tooltip>
  );
}
