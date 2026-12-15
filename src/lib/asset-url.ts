const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** Prefix a public/ asset path with the deployment base path (static export on a sub-path). */
export const assetUrl = (path: string) => `${basePath}${path}`;
