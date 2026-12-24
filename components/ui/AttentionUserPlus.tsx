// Separate the plus from the avatar so only the plus responds to hover.
export function AttentionUserPlus() {
  return (
    <svg width="18" height="18" viewBox="0 0 256 256" fill="none" stroke="currentColor"
      strokeWidth="16" strokeLinecap="round" overflow="visible" aria-hidden="true">
      <circle cx="108" cy="100" r="60" />
      <path d="M24 200c22-26 51-40 84-40s62 14 84 40" />
      <path className="hw-user-plus" d="M200 136h48M224 112v48" />
    </svg>
  );
}
