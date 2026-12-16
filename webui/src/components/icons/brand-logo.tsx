import { useId, type SVGProps } from "react";

export function BrandLogo(props: SVGProps<SVGSVGElement>) {
  const uid = useId().replaceAll(":", "");
  const bgId = `bm-bg-${uid}`;
  const rustId = `bm-rust-${uid}`;
  const steelId = `bm-steel-${uid}`;
  const clipId = `bm-clip-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id={bgId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2c2927" />
          <stop offset="55%" stopColor="#1b1918" />
          <stop offset="100%" stopColor="#100f0e" />
        </linearGradient>
        <linearGradient id={rustId} x1="20" y1="15" x2="46" y2="53" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#d98b3a" />
          <stop offset="35%" stopColor="#b85a22" />
          <stop offset="70%" stopColor="#8f3f1f" />
          <stop offset="100%" stopColor="#5b2818" />
        </linearGradient>
        <linearGradient id={steelId} x1="20" y1="11" x2="46" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f5f1ea" />
          <stop offset="55%" stopColor="#c9c3b8" />
          <stop offset="100%" stopColor="#8b857a" />
        </linearGradient>
        <clipPath id={clipId}>
          <path d="M21.5 16v17c0 10.2 3.4 15.2 10.5 15.2S42.5 43.2 42.5 33V16" stroke="#000" strokeWidth="10" fill="none" />
          <rect x="16.5" y="11" width="10.5" height="9" rx="1.6" />
          <rect x="37" y="11" width="10.5" height="9" rx="1.6" />
        </clipPath>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="15" fill={`url(#${bgId})`} stroke="#45403b" strokeWidth="1.4" />
      <path
        d="M21.5 16v17c0 10.2 3.4 15.2 10.5 15.2S42.5 43.2 42.5 33V16"
        stroke="#23140e"
        strokeWidth="11"
        fill="none"
      />
      <path
        d="M21.5 16v17c0 10.2 3.4 15.2 10.5 15.2S42.5 43.2 42.5 33V16"
        stroke={`url(#${rustId})`}
        strokeWidth="10"
        strokeLinecap="butt"
        fill="none"
      />
      <g clipPath={`url(#${clipId})`}>
        <ellipse cx="21" cy="27" rx="3" ry="2.2" fill="#e7a24f" opacity="0.8" />
        <ellipse cx="25" cy="39" rx="2.2" ry="3.2" fill="#7f3318" opacity="0.85" />
        <ellipse cx="32" cy="47" rx="4.5" ry="1.8" fill="#4b1e13" opacity="0.85" />
        <ellipse cx="39" cy="40" rx="2.6" ry="3.5" fill="#a94d24" opacity="0.8" />
        <ellipse cx="42" cy="29" rx="2.4" ry="2" fill="#5b2416" opacity="0.85" />
        <circle cx="20" cy="34" r="0.7" fill="#36150f" />
        <circle cx="30" cy="45" r="0.8" fill="#36150f" />
        <circle cx="41" cy="35" r="0.7" fill="#2d120d" />
        <circle cx="27" cy="30" r="0.6" fill="#4a1d13" />
      </g>
      <rect x="16.5" y="11" width="10.5" height="9" rx="1.6" fill={`url(#${steelId})`} stroke="#5d574f" strokeWidth="0.8" />
      <rect x="37" y="11" width="10.5" height="9" rx="1.6" fill={`url(#${steelId})`} stroke="#5d574f" strokeWidth="0.8" />
      <path d="M18 13.5h7.5M38.5 13.5H46" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity="0.45" />
      <circle cx="19" cy="18" r="0.8" fill="#a24a22" opacity="0.75" />
      <circle cx="24" cy="16.5" r="0.6" fill="#7d381c" opacity="0.7" />
      <circle cx="41" cy="17" r="0.8" fill="#9b4520" opacity="0.7" />
      <circle cx="45" cy="19" r="0.5" fill="#6f311a" opacity="0.7" />
    </svg>
  );
}
