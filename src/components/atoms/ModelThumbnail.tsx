import { AspectRatio } from '@/components/ui/aspect-ratio';
import { Skeleton } from '@/components/ui/skeleton';

/** Square preview image; a skeleton until the image is ready. */
export function ModelThumbnail({ src, alt }: { src: string | null; alt: string }) {
  return (
    <AspectRatio ratio={1} className="overflow-hidden rounded-lg bg-muted">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- runtime-rendered data URL
        <img src={src} alt={alt} className="size-full object-contain" />
      ) : (
        <Skeleton className="size-full" />
      )}
    </AspectRatio>
  );
}
