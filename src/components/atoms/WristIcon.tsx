/** Line drawing of a hand wearing a watch. */
export function WristIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M4 50 17 37M16 60l11-13" />
      <circle cx="22" cy="42" r="6.5" />
      <path d="M22 39v3l2 1.5M16.5 37l-2-2.500M27 47.500l2 2.500" />
      <path d="M24 34c3-6 7-10 13-11l19-5c3-.6 4 2.500 1.500 3.500L45 26" />
      <path d="M45 26l13-1.500c3-.2 3.300 3 .6 3.600L46 31M46 31l11.500 1c2.700.4 2.300 3.500-.4 3.500L44 36M44 36l8 2.500c2.300.9 1.400 3.600-1 3.100L38 39" />
      <path d="M38 39c-1 4-4 6.500-9 7M34 27c1.500-4 4-7 8-9" />
    </svg>
  );
}
