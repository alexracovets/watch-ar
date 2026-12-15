import type { ReactNode } from 'react';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export interface SettingsCardProps {
  title: string;
  description?: string;
  /** control in the header's right corner, e.g. an on/off switch */
  action?: ReactNode;
  children: ReactNode;
}

/** A titled group of settings. */
export function SettingsCard({ title, description, action, children }: SettingsCardProps) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent className="grid gap-4">{children}</CardContent>
    </Card>
  );
}
