function MokaPot() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="#F7C5D0"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9.5 2.5h5l-.5 2h-4z" />
      <path d="M8.5 4.5h7l1.5 7H7z" />
      <path d="M7 11.5h10l-2 9.5H9z" />
      <path d="M17 6h2.5l-1.8 4.5" />
      <path d="M8.5 6.5 6 5.5" />
    </svg>
  );
}

/** Wordmark on the left, burgundy moka-pot badge on the right (Design §3). */
export function BrandLockup() {
  return (
    <div className="flex items-center gap-3">
      <h1 className="font-display text-4xl font-bold tracking-wide text-burg md:text-5xl">
        BREWROUTE
      </h1>
      <span
        data-testid="brand-badge"
        className="flex h-[46px] w-[46px] items-center justify-center rounded-full bg-burg"
      >
        <MokaPot />
      </span>
    </div>
  );
}
