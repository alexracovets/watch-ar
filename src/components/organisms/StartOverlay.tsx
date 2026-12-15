'use client';

import { HandIcon, VideoIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { useTryOnStore } from '@/store/tryon-store';

/** First screen over the empty viewport: start the camera or the demo hand. */
export function StartOverlay() {
  const { startCamera, startDemo } = useTryOnStore.getState();
  return (
    <div className="absolute inset-0 z-10 grid place-items-center bg-background p-6">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <CardTitle className="text-2xl">
            WatchAR
          </CardTitle>
          <CardDescription>
            Real-time watch try-on. Hold your forearm up with the back of your hand facing the camera.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap justify-center gap-2">
          <Button size="lg" onClick={() => void startCamera()}>
            <VideoIcon data-icon="inline-start" /> Start camera
          </Button>
          <Button size="lg" variant="outline" onClick={() => startDemo()}>
            <HandIcon data-icon="inline-start" /> Demo without camera
          </Button>
        </CardContent>
        <CardFooter className="justify-center text-xs text-muted-foreground">
          Everything runs locally in your browser. No video leaves this computer.
        </CardFooter>
      </Card>
    </div>
  );
}
