export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" fill="var(--color-accent)" />
      <path d="M12.5 5h7l4.5 15h-16z" fill="var(--color-accent-contrast)" opacity="0.28" />
      <circle cx="16" cy="7" r="3" fill="var(--color-accent-contrast)" />
      <ellipse cx="16" cy="24" rx="9" ry="3" fill="var(--color-accent-contrast)" />
      <path d="M16 15l1.1 2.3 2.5.3-1.9 1.7.5 2.5-2.2-1.2-2.2 1.2.5-2.5-1.9-1.7 2.5-.3z" fill="var(--color-accent-contrast)" />
    </svg>
  );
}
