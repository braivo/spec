/**
 * The Braivo mark: two open corners holding a block of content. `detail` adds
 * lines of content to the block, for sizes from 48px. The favicon is a separate,
 * pixel-fitted drawing (public/favicon.svg).
 */
export function Mark({ size = 22, detail = false }: { size?: number; detail?: boolean }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" className="shrink-0">
      <path d="M2 2H10V5H5V10H2ZM22 22H14V19H19V14H22Z" className="fill-fd-foreground" />
      <rect x="8" y="8" width="8" height="8" rx="1" className="fill-fd-primary" />
      {detail && (
        <g className="fill-fd-primary-foreground">
          <rect x="9.6" y="10" width="3.4" height=".9" rx=".3" />
          <rect x="9.6" y="11.6" width="4.8" height=".9" rx=".3" opacity=".75" />
          <rect x="9.6" y="13.2" width="4" height=".9" rx=".3" opacity=".75" />
        </g>
      )}
    </svg>
  );
}

/** The mark with the name beside it. */
export function Brand() {
  return (
    <>
      <Mark />
      <span className="text-[17px] font-semibold tracking-[-0.015em]">Braivo</span>
    </>
  );
}
