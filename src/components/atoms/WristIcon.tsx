import { useId } from 'react';

/**
 * A left hand from the back, wearing a watch: a solid silhouette with the watch cut out of it. The arm
 * runs off the bottom edge, so it is meant for a round frame that clips it.
 */
export function WristIcon({ className }: { className?: string }) {
  const cut = useId();
  return (
    <svg viewBox="0 0 96 96" className={className} aria-hidden>
      <mask id={cut}>
        <rect width="96" height="96" fill="white" />
        {/* a little air on either side of the strap and around the case */}
        <path d="M20 63.500h56v17H20z" fill="black" />
        <circle cx="47" cy="72" r="13.300" fill="black" />
      </mask>
      <g mask={`url(#${cut})`} fill="currentColor" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M34 96V70c0-4-.800-6.500-2-9-1-2.200-1.500-4.500-1.500-7.500V43h32.200v10.500c0 3-.400 5.300-1.400 7.500-1.200 2.500-1.800 5-1.800 9v26z"
          stroke="none"
        />
        <path d="M34 43V25M42.300 42V17M50.800 42v-23.500M59.200 43V27" strokeWidth="7" fill="none" />
        <path d="M60 55.500c5-1.800 8-5.200 10-9.800 1-2.300 2.200-4 4-5.400" strokeWidth="7.400" fill="none" />
      </g>
      <path d="M32.500 66h29v12h-29z" fill="currentColor" />
      <circle cx="47" cy="72" r="11" fill="currentColor" />
      <circle cx="47" cy="72" r="8.200" className="fill-neutral-900" />
      <path d="M47 67v5l3.400 2.200" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
