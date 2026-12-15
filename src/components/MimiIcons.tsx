import React from "react";

interface IconProps {
  size?: number;
  className?: string;
}

export function RibbonBowIcon({ size = 18, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M12 12C9.4 9.1 5.6 7.4 4.1 8.8c-1.4 1.3-.3 4.8 3.2 5.4 1.8.3 3.4-.7 4.7-2.2Zm0 0c2.6-2.9 6.4-4.6 7.9-3.2 1.4 1.3.3 4.8-3.2 5.4-1.8.3-3.4-.7-4.7-2.2Z"
        fill="var(--crest-ribbon, #ffd8e8)"
        stroke="var(--pink-dark)"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M11 13.3 8.4 19.2M13 13.3l2.6 5.9"
        stroke="var(--pink-dark)"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="2.1" fill="var(--pink)" stroke="var(--pink-dark)" strokeWidth="1.4" />
    </svg>
  );
}

export function FlowerIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <circle cx="12" cy="6.2" r="3.2" fill="var(--crest-ribbon, #ffd8e8)" stroke="var(--pink-dark)" strokeWidth="1.4" />
      <circle cx="17.5" cy="10.2" r="3.2" fill="var(--crest-ribbon-tail, #ffc6de)" stroke="var(--pink-dark)" strokeWidth="1.4" />
      <circle cx="15.4" cy="16.6" r="3.2" fill="var(--crest-ribbon, #ffd8e8)" stroke="var(--pink-dark)" strokeWidth="1.4" />
      <circle cx="8.6" cy="16.6" r="3.2" fill="var(--crest-ribbon-tail, #ffc6de)" stroke="var(--pink-dark)" strokeWidth="1.4" />
      <circle cx="6.5" cy="10.2" r="3.2" fill="var(--crest-ribbon, #ffd8e8)" stroke="var(--pink-dark)" strokeWidth="1.4" />
      <circle cx="12" cy="12" r="2.7" fill="var(--crest-gold, #ffe59e)" stroke="var(--pink-dark)" strokeWidth="1.3" />
    </svg>
  );
}

export function SparkleIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M12 2.5 14.3 9.7 21.5 12l-7.2 2.3L12 21.5l-2.3-7.2L2.5 12l7.2-2.3L12 2.5Z"
        fill="var(--crest-gold, #ffe59e)"
        stroke="var(--pink-dark)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="18.5" cy="5.5" r="1.3" fill="var(--pink)" />
    </svg>
  );
}

export function SproutIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M12 20V11"
        stroke="#5ea882"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M12 12c-4.5 0-7-2.6-7-6 3.9 0 7 2 7 6Z"
        fill="#bfead2"
        stroke="#5ea882"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M12 14c4.5 0 7-2.6 7-6-3.9 0-7 2-7 6Z"
        fill="#d7f3e3"
        stroke="#5ea882"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CloudIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M7.2 18.2h10.1a4 4 0 0 0 .6-7.95A5.4 5.4 0 0 0 7.4 8.9a4.4 4.4 0 0 0-.2 9.3Z"
        fill="var(--icon-tint-lav)"
        stroke="var(--pink)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HeartIcon({
  size = 16,
  filled = false,
  className = "",
}: IconProps & { filled?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M12 20.2s-7.4-4.7-9.1-9C1.7 8 3.9 4.8 7.2 4.8c2 0 3.7 1.1 4.8 2.7 1.1-1.6 2.8-2.7 4.8-2.7 3.3 0 5.5 3.2 4.3 6.4-1.7 4.3-9.1 9-9.1 9Z"
        fill={filled ? "var(--pink)" : "var(--icon-tint)"}
        stroke="var(--pink-dark)"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function EnvelopeIcon({ size = 17, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <rect
        x="3"
        y="5.5"
        width="18"
        height="13"
        rx="3.2"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="m4.5 7 7.5 5.8L19.5 7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HomeIcon({ size = 17, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M4 10.6 12 4l8 6.6V19a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 19v-8.4Z"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M9.8 20.8v-5.6h4.4v5.6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SearchIcon({ size = 17, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <circle
        cx="10.8"
        cy="10.8"
        r="6.2"
        fill="var(--icon-tint-lav)"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="m15.6 15.6 4.4 4.4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function UserIcon({ size = 17, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="8.3"
        r="3.7"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="M5 19.5c1.1-3.4 3.8-5.1 7-5.1s5.9 1.7 7 5.1"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BookmarkIcon({
  size = 17,
  filled = false,
  className = "",
}: IconProps & { filled?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M6.5 4.5h11a1.5 1.5 0 0 1 1.5 1.5v14l-7-4.4L5 20V6a1.5 1.5 0 0 1 1.5-1.5Z"
        fill={filled ? "var(--pink)" : "var(--icon-tint)"}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PencilIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="m15.8 4.8 3.4 3.4L8.4 19l-4.2.8.8-4.2L15.8 4.8Z"
        fill="var(--icon-tint-warm)"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PlusIcon({ size = 17, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MoonIcon({ size = 17, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M19.5 14.5A7.8 7.8 0 0 1 9.5 4.5a7.8 7.8 0 1 0 10 10Z"
        fill="var(--icon-tint-lav)"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SunIcon({ size = 17, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="4.2"
        fill="var(--icon-tint-warm)"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="M12 2.8v2.1M12 19.1v2.1M4.8 4.8l1.5 1.5M17.7 17.7l1.5 1.5M2.8 12h2.1M19.1 12h2.1M4.8 19.2l1.5-1.5M17.7 6.3l1.5-1.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PaletteIcon({ size = 17, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2.1-.9 2.1-1.9 0-.6-.2-1-.4-1.4-.3-.5-.1-1.2.6-1.2h2.1a4.1 4.1 0 0 0 4.1-4.1c0-4.7-3.8-8.4-8.5-8.4Z"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="8.4" cy="10.2" r="1.1" fill="var(--pink)" />
      <circle cx="11.8" cy="7.9" r="1.1" fill="var(--crest-lav, #a78bfa)" />
      <circle cx="15.4" cy="10" r="1.1" fill="var(--pink-dark)" />
      <circle cx="8.8" cy="14" r="1.1" fill="var(--crest-gold, #fcd34d)" />
    </svg>
  );
}

export function CompassIcon({ size = 17, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="8.5"
        fill="var(--icon-tint-lav)"
        stroke="var(--pink)"
        strokeWidth="1.6"
      />
      <path
        d="m15.4 8.6-2 4.8-4.8 2 2-4.8 4.8-2Z"
        fill="var(--icon-tint)"
        stroke="var(--pink-dark)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ImageIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <rect
        x="3.5"
        y="4.5"
        width="17"
        height="15"
        rx="3"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="8.8" cy="9.5" r="1.5" fill="var(--pink)" />
      <path
        d="m5 17 4.7-4.5 3.3 3.1 2.5-2.3 3.5 3.7"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function VideoIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <rect
        x="3.2"
        y="6.2"
        width="12.6"
        height="11.6"
        rx="2.6"
        fill="var(--icon-tint-lav)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="m15.8 10.3 4.8-2.6v8.6l-4.8-2.6v-3.4Z"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SmileIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="8.5"
        fill="var(--icon-tint-warm)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="9.2" cy="10.2" r="1.1" fill="currentColor" />
      <circle cx="14.8" cy="10.2" r="1.1" fill="currentColor" />
      <path
        d="M8.8 14.3c.9 1.3 2 1.9 3.2 1.9s2.3-.6 3.2-1.9"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PhoneIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M6.4 4.2h3.1l1.4 3.8-1.9 1.6a12.5 12.5 0 0 0 5.4 5.4l1.6-1.9 3.8 1.4v3.1a1.8 1.8 0 0 1-1.9 1.8C10.5 19.1 4.9 13.5 4.6 6.1a1.8 1.8 0 0 1 1.8-1.9Z"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PhoneOffIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M3.6 15.2c4.9-3.9 11.9-3.9 16.8 0l1.1-2.5a1.6 1.6 0 0 0-.5-1.9c-5.4-4-12.6-4-18 0a1.6 1.6 0 0 0-.5 1.9l1.1 2.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function MicIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <rect
        x="9"
        y="3.5"
        width="6"
        height="10.5"
        rx="3"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M6 11.2a6 6 0 0 0 12 0M12 17.2v3.3M9 20.5h6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MicOffIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M9 9.5V11a3 3 0 0 0 5.1 2.1M15 9.8V6.5a3 3 0 0 0-5.4-1.8M6 11.2a6 6 0 0 0 9.6 4.8M12 17.2v3.3M9 20.5h6M4 4l16 16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function VideoOffIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M15.8 10.3 20.6 7.7v8.6l-4.8-2.6M9.5 6.2h3.7a2.6 2.6 0 0 1 2.6 2.6v3.7M14.2 17.8H5.8a2.6 2.6 0 0 1-2.6-2.6V8.8c0-.8.3-1.5.9-2M4 4l16 16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ScreenShareIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <rect
        x="3.2"
        y="4.5"
        width="17.6"
        height="12.2"
        rx="2.4"
        fill="var(--icon-tint-lav)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M8.5 19.5h7M12 16.7v2.8M12 13.4V8.5m0 0-2.4 2.3M12 8.5l2.4 2.3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MaximizeIcon({ size = 15, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MinimizeIcon({ size = 15, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M9 4v3.5A1.5 1.5 0 0 1 7.5 9H4M20 9h-3.5A1.5 1.5 0 0 1 15 7.5V4M15 20v-3.5a1.5 1.5 0 0 1 1.5-1.5H20M4 15h3.5A1.5 1.5 0 0 1 9 16.5V20"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShareIcon({ size = 15, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <circle cx="18" cy="5.5" r="2.7" fill="var(--icon-tint)" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="6" cy="12" r="2.7" fill="var(--icon-tint)" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="18" cy="18.5" r="2.7" fill="var(--icon-tint)" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M8.5 10.7 15.4 6.8M8.5 13.3l6.9 3.9"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DownloadIcon({ size = 15, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M12 4.5v10m0 0-3.8-3.8M12 14.5l3.8-3.8M4.5 17.5v1a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-1"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function QuoteIcon({ size = 15, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M4.8 6.5h6v5.2a4.8 4.8 0 0 1-3.8 4.7M13.6 6.5h6v5.2a4.8 4.8 0 0 1-3.8 4.7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CompactLayoutIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <rect
        x="3.2"
        y="4.2"
        width="17.6"
        height="15.6"
        rx="4"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <path
        d="M8.4 4.4v15.2M15.6 4.4v15.2M8.4 10.2h7.2M8.4 14.5h7.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BoltIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M13.3 2.8 5.2 13.4h5.6L9.9 21.2l8.9-10.8h-5.6l.1-7.6Z"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FlipCameraIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M4.5 8.5a2 2 0 0 1 2-2h2l1.2-1.7h4.6l1.2 1.7h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-8Z"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 11.4a3.1 3.1 0 0 1 4.9-.5M14.5 13.6a3.1 3.1 0 0 1-4.9.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M14.8 9.4v1.8H13M9.2 15.6v-1.8H11"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LogoutIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M10 4.5H6.5A2 2 0 0 0 4.5 6.5v11a2 2 0 0 0 2 2H10M14.5 8l4.5 4-4.5 4M9.5 12H19"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PollIcon({ size = 15, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <rect
        x="3.5"
        y="4.5"
        width="17"
        height="15"
        rx="3.2"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M7.5 14.5v-3M12 14.5v-6M16.5 14.5v-4.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function WelcomeBowCrest({ className = "" }: { className?: string }) {
  return (
    <svg
      width="86"
      height="66"
      viewBox="0 0 96 72"
      fill="none"
      className={`welcome-crest-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M14 20l1.6 4.4 4.4 1.6-4.4 1.6L14 32l-1.6-4.4L8 26l4.4-1.6L14 20Z"
        fill="var(--crest-gold, #ffe59e)"
      />
      <circle cx="79" cy="18" r="2.8" fill="var(--pink)" opacity="0.7" />
      <circle cx="84" cy="27" r="1.8" fill="var(--crest-lav, #c8b6ff)" />
      <path
        d="M44 38 30 60c2.2 2.4 6.2 2.6 8.8.4L48 45l9.2 15.4c2.6 2.2 6.6 2 8.8-.4L52 38"
        fill="var(--crest-ribbon-tail, #ffc6de)"
        stroke="var(--pink-dark)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M47 34C39 22.5 23 15.5 18 22.5c-4.6 6.4 1.4 18.8 14.8 19.8 6.4.5 11.2-3 14.2-8.3Zm2 0c8-11.5 24-18.5 29-11.5 4.6 6.4-1.4 18.8-14.8 19.8-6.4.5-11.2-3-14.2-8.3Z"
        fill="var(--crest-ribbon, #ffd8e8)"
        stroke="var(--pink-dark)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M25 27.5c4.5 1.8 9.2 3.2 14.5 4.2M71 27.5c-4.5 1.8-9.2 3.2-14.5 4.2"
        stroke="var(--pink-dark)"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.55"
      />
      <rect
        x="41.5"
        y="28"
        width="13"
        height="13"
        rx="6.5"
        fill="var(--pink)"
        stroke="var(--pink-dark)"
        strokeWidth="2"
      />
      <circle cx="48" cy="34.5" r="2.6" fill="#fff7fb" opacity="0.75" />
    </svg>
  );
}

export function CalendarIcon({ size = 17, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <rect
        x="3.5"
        y="5"
        width="17"
        height="15.5"
        rx="3.5"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="M3.5 9.8h17M8 3.2v3.2M16 3.2v3.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="8.5" cy="14" r="1.15" fill="var(--pink-dark)" />
      <circle cx="12" cy="14" r="1.15" fill="currentColor" />
      <circle cx="15.5" cy="14" r="1.15" fill="currentColor" />
      <circle cx="8.5" cy="17.3" r="1.15" fill="currentColor" />
      <circle cx="12" cy="17.3" r="1.15" fill="var(--pink-dark)" />
    </svg>
  );
}

export function DropletIcon({ size = 15, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="M12 3.2C8.6 8.1 5.6 11.4 5.6 15a6.4 6.4 0 0 0 12.8 0c0-3.6-3-6.9-6.4-11.8Z"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PillIcon({ size = 15, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <rect
        x="3.5"
        y="8.5"
        width="17"
        height="7"
        rx="3.5"
        transform="rotate(-35 12 12)"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="M10.1 9.4 13.9 14.6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SyringeIcon({ size = 15, className = "" }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`mimi-svg ${className}`}
      aria-hidden="true"
    >
      <path
        d="m18.5 3.5 2 2M15.5 6.5l2 2M14.5 5.5l4 4M7.2 12.8l7.3-7.3 4 4-7.3 7.3H7.2v-4Z"
        fill="var(--icon-tint)"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="m7.2 16.8-3.4 3.4M10.2 9.8l2 2"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}
