import type { ReactElement } from 'react';

interface CoverFallbackProps {
  slug: string;
}

export function humanizeSlug(slug: string): string {
  const noDate = slug.replace(/^\d{4}-\d{2}-\d{2}-/, '');
  const words = noDate.replace(/-/g, ' ').trim();
  if (!words) return slug;
  return words.replace(/\b\w/g, (char) => char.toUpperCase());
}

export function CoverFallback({ slug }: CoverFallbackProps): ReactElement {
  const display = humanizeSlug(slug);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1920 1080"
      preserveAspectRatio="xMidYMid slice"
      style={{ width: '100%', height: '100%', display: 'block' }}
      aria-label={`Cover placeholder for ${display}`}
    >
      <defs>
        <linearGradient id={`grad-${slug}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#060914" />
          <stop offset="50%" stopColor="#0e1224" />
          <stop offset="100%" stopColor="#050810" />
        </linearGradient>
        <radialGradient id={`bloom-${slug}`} cx="22%" cy="30%" r="60%">
          <stop offset="0%" stopColor="rgba(110, 138, 255, 0.42)" />
          <stop offset="100%" stopColor="rgba(110, 138, 255, 0)" />
        </radialGradient>
      </defs>
      <rect width="1920" height="1080" fill={`url(#grad-${slug})`} />
      <rect width="1920" height="1080" fill={`url(#bloom-${slug})`} />
      <text
        x="960"
        y="540"
        textAnchor="middle"
        dominantBaseline="middle"
        fontFamily="Bricolage Grotesque, system-ui, sans-serif"
        fontWeight="600"
        fontSize="120"
        fill="#f5f6f9"
      >
        {display}
      </text>
    </svg>
  );
}
