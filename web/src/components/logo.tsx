import { SITE } from "@/config/site";

/** The Dropper mark: a drop splitting into three, amber and sky. Drawn on a 64 grid. */
export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      style={glow ? { filter: "drop-shadow(0 0 10px rgba(255,184,77,0.45))" } : undefined}
    >
      <path d="M32 6C25 16 18 23 18 31a14 14 0 0 0 28 0c0-8-7-15-14-25z" stroke="#FFB84D" strokeWidth={4} strokeLinejoin="round" />
      <circle cx="16" cy="54" r="4" fill="#7CC7FF" />
      <circle cx="32" cy="57" r="4" fill="#7CC7FF" />
      <circle cx="48" cy="54" r="4" fill="#7CC7FF" />
    </svg>
  );
}

/** The brand name as a logo: "Drop" + "per" in amber. */
export function Wordmark({ className = "" }: { className?: string }) {
  const name = SITE.brand.name;
  return (
    <span className={`font-semibold tracking-tight ${className}`}>
      {name.slice(0, 4)}
      <span className="text-gold">{name.slice(4)}</span>
    </span>
  );
}
