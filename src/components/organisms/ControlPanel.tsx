'use client';

import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTryOnStore, type PanelTab } from '@/store/tryon-store';
import { SettingsCard } from '@/components/molecules/SettingsCard';
import { StageToolbar } from './StageToolbar';
import { TrackingSettings } from './TrackingSettings';
import { WatchAppearanceSettings } from './WatchAppearanceSettings';
import { WatchCatalog } from './WatchCatalog';
import { WatchFitSettings } from './WatchFitSettings';

/**
 * Watch choice and fit, and tracking settings.
 * @param compact without what the phone screen already has: the watch choice and keyboard shortcuts
 */
export function ControlPanel({ compact = false }: { compact?: boolean }) {
  const tab = useTryOnStore((s) => s.tab);
  const setTab = useTryOnStore((s) => s.setTab);
  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as PanelTab)} className="h-full min-h-0 gap-0">
      <div className="border-b p-3">
        <TabsList className="w-full">
          <TabsTrigger value="watch">{compact ? 'Watch' : 'Watches'}</TabsTrigger>
          <TabsTrigger value="tracking">Tracking</TabsTrigger>
        </TabsList>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <TabsContent value="watch" className="grid gap-3 p-3">
          {!compact && <WatchCatalog />}
          <WatchFitSettings />
          <WatchAppearanceSettings />
        </TabsContent>
        <TabsContent value="tracking" className="grid gap-3 p-3">
          {compact && (
            <SettingsCard title="Camera">
              <StageToolbar compact />
            </SettingsCard>
          )}
          <TrackingSettings shortcuts={!compact} />
        </TabsContent>
      </ScrollArea>
    </Tabs>
  );
}
