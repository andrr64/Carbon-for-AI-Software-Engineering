import { cn } from '@/lib/utils';

interface CarbonLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-7 w-7 rounded-lg',
  md: 'h-9 w-9 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
} as const;

export function CarbonLogo({ size = 'md', className }: CarbonLogoProps) {
  return (
    <div
      className={cn(
        'inline-flex shrink-0 items-center justify-center border border-border bg-primary text-primary-foreground shadow-sm',
        SIZE_CLASSES[size],
        className,
      )}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-[68%] w-[68%]"
      >
        {/* Hexagonal Carbon ring forming an open "C" */}
        <path
          d="M22.5 9.5L16 5.75L7.5 10.65V21.35L16 26.25L22.5 22.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* 3 connected atomic nodes (Browser -> Server -> Database) */}
        <path
          d="M12.5 16H19.5M19.5 16L23.5 12M19.5 16L23.5 20"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.7"
        />
        <circle cx="12.5" cy="16" r="2.2" fill="#38bdf8" />
        <circle cx="19.5" cy="16" r="2.2" fill="#a78bfa" />
        <circle cx="24" cy="12" r="1.9" fill="#34d399" />
        <circle cx="24" cy="20" r="1.9" fill="#34d399" />
      </svg>
    </div>
  );
}
