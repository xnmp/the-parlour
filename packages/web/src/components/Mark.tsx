/** The house mark: a spade shading into a club — used in the header and hero. */
export function Mark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      style={{ display: 'block', flex: 'none' }}
    >
      <path
        d="M24 6C24 6 10 16 10 26a8 8 0 0 0 13 6c-.6 3.2-2 5.6-4 7h10c-2-1.4-3.4-3.8-4-7a8 8 0 0 0 13-6C38 16 24 6 24 6z"
        fill="var(--brass)"
        stroke="var(--brass-deep)"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}
