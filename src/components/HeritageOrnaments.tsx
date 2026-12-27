"use client";

export function LotusBookCrest({
  className = "h-6 w-6",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Minimalist Lotus Petals */}
      <path
        d="M18 4C15.5 8.5 15.5 13 18 16.5C20.5 13 20.5 8.5 18 4Z"
        stroke="#D98A1F"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M18 16.5C13.5 14 10 10.5 8.5 6.5C12.5 7 15.8 10 18 16.5Z"
        stroke="#D98A1F"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M18 16.5C22.5 14 26 10.5 27.5 6.5C23.5 7 20.2 10 18 16.5Z"
        stroke="#D98A1F"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Open Book Folio Base */}
      <path
        d="M6 19.5C10 18 14.5 19 18 22C21.5 19 26 18 30 19.5V29.5C26 28 21.5 29 18 31.5C14.5 29 10 28 6 29.5V19.5Z"
        stroke="#FBF6EE"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M18 22V31.5" stroke="#D98A1F" strokeWidth="1.4" />
    </svg>
  );
}

export function ArtisanDivider({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex items-center justify-center gap-3 py-2 ${className}`}
      aria-hidden="true"
    >
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#D98A1F]/45 to-[#B8860B]/60" />
      <svg
        width="36"
        height="14"
        viewBox="0 0 36 14"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M18 1L23 7L18 13L13 7L18 1Z"
          stroke="#B8860B"
          strokeWidth="1.2"
          fill="#FBF6EE"
        />
        <circle cx="18" cy="7" r="1.8" fill="#C84B31" />
        <circle cx="6" cy="7" r="1.4" fill="#D98A1F" fillOpacity="0.7" />
        <circle cx="30" cy="7" r="1.4" fill="#D98A1F" fillOpacity="0.7" />
      </svg>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#D98A1F]/45 to-[#B8860B]/60" />
    </div>
  );
}

export function JharokhaArchAccent({
  className = "w-full h-7",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 320 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M4 27C4 20 20 14 48 14C78 14 96 6 120 6C138 6 150 2 160 1C170 2 182 6 200 6C224 6 242 14 272 14C300 14 316 20 316 27"
        stroke="#D98A1F"
        strokeOpacity="0.65"
        strokeWidth="1.4"
      />
      <circle cx="160" cy="7" r="2.2" fill="#D98A1F" />
    </svg>
  );
}
