import { useId, type SVGProps } from "react";

export function BrandLogo(props: SVGProps<SVGSVGElement>) {
  const uid = useId().replaceAll(":", "");
  const bgId = `bm-bg-${uid}`;
  const arcId = `bm-arc-${uid}`;
  const sparkId = `bm-spark-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient
          id={bgId}
          x1="8"
          y1="6"
          x2="56"
          y2="58"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#1e1b4b" />
        </linearGradient>
        <linearGradient
          id={arcId}
          x1="15"
          y1="16"
          x2="49"
          y2="49"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="55%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#818cf8" />
        </linearGradient>
        <linearGradient
          id={sparkId}
          x1="32"
          y1="12"
          x2="32"
          y2="30"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="15"
        fill={`url(#${bgId})`}
        stroke="#334155"
        strokeWidth="1.5"
      />
      <path
        d="M19.5 21v14.5C19.5 42.404 25.096 48 32 48s12.5-5.596 12.5-12.5V21"
        stroke={`url(#${arcId})`}
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <rect x="16.25" y="15" width="6.5" height="6.5" rx="2" fill="#e0f2fe" />
      <rect x="41.25" y="15" width="6.5" height="6.5" rx="2" fill="#a5b4fc" />
      <path
        d="M32 14v11.5m-4.25-3.75L32 26l4.25-4.25"
        stroke={`url(#${sparkId})`}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="13.5" r="2.2" fill="#38bdf8" />
    </svg>
  );
}
