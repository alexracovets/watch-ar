import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import { defineConfig, globalIgnores } from 'eslint/config';

// Atomic-design layering: each layer may import only from the layers below it,
// and only organisms/pages talk to the store.
const LAYERS = ['ui', 'atoms', 'molecules', 'organisms', 'templates', 'pages'];
const layerRule = (layer) => {
  const above = LAYERS.slice(LAYERS.indexOf(layer) + 1).map((l) => `@/components/${l}/*`);
  const store = ['organisms', 'pages'].includes(layer) ? [] : ['@/store/*'];
  return {
    files: [`src/components/${layer}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: [...above, ...store], message: `${layer} may only use lower layers (${LAYERS.join(' → ')}) and no store unless organism/page.` }] },
      ],
    },
  };
};

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // The R3F scene mutates three.js objects (uniforms, matrices, cameras) every frame inside
    // useFrame and effects; that is the intended imperative escape hatch, not React state.
    files: ['src/scene/**/*.{ts,tsx}'],
    rules: { 'react-hooks/immutability': 'off' },
  },
  ...LAYERS.slice(0, -1).map(layerRule), // pages sit on top: nothing to restrict
  globalIgnores(['.next/**', 'out/**', 'next-env.d.ts', 'public/**', 'tools/**']),
]);
