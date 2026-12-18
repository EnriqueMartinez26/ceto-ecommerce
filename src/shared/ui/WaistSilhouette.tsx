type WaistSilhouetteProps = {
  variant: "hero" | "signature";
  className?: string;
};

export function WaistSilhouette({ variant, className }: WaistSilhouetteProps) {
  if (variant === "signature") {
    return (
      <svg
        className={className}
        viewBox="0 0 56 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        focusable="false"
        role="presentation"
      >
        <path
          d="M19 6C25 18 24 27 19 36C14 45 14 52 17 58"
          stroke="#321425"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M40 8C33 20 33 28 38 38C42 46 41 53 37 58"
          stroke="#321425"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M45 19C48 29 48 40 44 50"
          stroke="#A31250"
          strokeWidth="2.25"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      className={className}
      viewBox="0 0 300 360"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      role="presentation"
    >
      {/* Three-quarter natural waist silhouette bleeding cleanly from top edge to bottom edge */}
      <path
        d="M142 0C148 48 144 98 124 146C106 188 76 228 84 292C88 320 96 342 104 360H234C244 334 252 302 244 260C236 218 206 184 202 146C198 106 218 54 238 0H142Z"
        fill="#FFC1D5"
        fillOpacity="0.68"
      />
      {/* Natural back-lumbar-to-hip curve */}
      <path
        d="M142 0C148 48 144 98 124 146C106 188 76 228 84 292C88 320 96 342 104 360"
        stroke="#321425"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Three-quarter front rib-waist-hip curve */}
      <path
        d="M238 0C218 54 198 106 202 146C206 184 236 218 244 260C252 302 244 334 234 360"
        stroke="#321425"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Natural kinetic motion sweep */}
      <path
        d="M258 84C274 146 274 218 256 294"
        stroke="#A31250"
        strokeWidth="2.75"
        strokeLinecap="round"
      />
      <path
        d="M112 118C98 158 76 196 66 244"
        stroke="#A31250"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
    </svg>
  );
}
