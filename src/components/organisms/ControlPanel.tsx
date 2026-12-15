'use client';

import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTryOnStore, type PanelTab } from '@/store/tryon-store';
import { TrackingSettings } from './TrackingSettings';
import { WatchAppearanceSettings } from './WatchAppearanceSettings';
import { WatchCatalog } from './WatchCatalog';
import { WatchFitSettings } from './WatchFitSettings';

/** Side panel: watch choice and fit, and tracking settings. */
export function ControlPanel() {
  const tab = useTryOnStore((s) => s.tab);
  const setTab = useTryOnStore((s) => s.setTab);
  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as PanelTab)} className="h-full min-h-0 gap-0">
      <div className="border-b p-3">
        <TabsList className="w-full">
          <TabsTrigger value="watch">Watches</TabsTrigger>
          <TabsTrigger value="tracking">Tracking</TabsTrigger>
        </TabsList>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <TabsContent value="watch" className="grid gap-3 p-3">
          <WatchCatalog />
          <WatchFitSettings />
          <WatchAppearanceSettings />
        </TabsContent>
        <TabsContent value="tracking" className="grid gap-3 p-3">
          <TrackingSettings />
        </TabsContent>
      </ScrollArea>
    </Tabs>
  );
}
