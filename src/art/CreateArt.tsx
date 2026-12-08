export function PreviewLandscape({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 616 405" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="pl-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f8ed6" />
          <stop offset="0.45" stopColor="#67b7ea" />
          <stop offset="0.78" stopColor="#b7e2fa" />
          <stop offset="1" stopColor="#e3f4ff" />
        </linearGradient>
        <radialGradient id="pl-sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="0.45" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pl-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a9c4db" />
          <stop offset="1" stopColor="#d9e9f4" />
        </linearGradient>
        <linearGradient id="pl-main" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#7e9cba" />
          <stop offset="0.55" stopColor="#5f7f9f" />
          <stop offset="1" stopColor="#3d5c78" />
        </linearGradient>
        <linearGradient id="pl-forest" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3d6f4b" />
          <stop offset="1" stopColor="#25492f" />
        </linearGradient>
        <linearGradient id="pl-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6db6dd" />
          <stop offset="0.5" stopColor="#3f8cbe" />
          <stop offset="1" stopColor="#2a6b98" />
        </linearGradient>
        <linearGradient id="pl-grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fb454" />
          <stop offset="0.6" stopColor="#5d9643" />
          <stop offset="1" stopColor="#3d6f31" />
        </linearGradient>
        <linearGradient id="pl-stone" x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0" stopColor="#b6bec6" />
          <stop offset="0.5" stopColor="#8e979f" />
          <stop offset="1" stopColor="#666e77" />
        </linearGradient>
        <filter id="pl-soft"><feGaussianBlur stdDeviation="2.4" /></filter>
        <filter id="pl-soft-sm"><feGaussianBlur stdDeviation="1.2" /></filter>
        <clipPath id="pl-arch">
          <path d="M440 340V222a75 75 0 0 1 150 0v118h-42V226a33 33 0 0 0-66 0v114Z" />
        </clipPath>
      </defs>

      <rect width="616" height="405" fill="url(#pl-sky)" />
      <circle cx="104" cy="66" r="150" fill="url(#pl-sun)" />

      <g fill="#ffffff" opacity="0.92" filter="url(#pl-soft)">
        <ellipse cx="132" cy="74" rx="62" ry="24" />
        <ellipse cx="186" cy="62" rx="48" ry="20" />
        <ellipse cx="80" cy="60" rx="36" ry="16" />
        <ellipse cx="388" cy="52" rx="58" ry="20" />
        <ellipse cx="438" cy="44" rx="40" ry="16" />
        <ellipse cx="540" cy="86" rx="52" ry="18" />
      </g>
      <g fill="#cfe3f3" opacity="0.6" filter="url(#pl-soft)">
        <ellipse cx="132" cy="92" rx="56" ry="12" />
        <ellipse cx="388" cy="66" rx="48" ry="10" />
        <ellipse cx="540" cy="100" rx="44" ry="9" />
      </g>

      <path
        d="M0 262 74 196 128 232 206 150 268 214 342 166 410 232 480 178 546 226 616 192v92H0Z"
        fill="url(#pl-far)"
      />
      <g fill="#f4fbff" opacity="0.95">
        <path d="M206 150l24 30-14-5-10 12-10-12-12 6Z" />
        <path d="M342 166l22 27-13-4-9 10-8-11-11 5Z" />
        <path d="M480 178l18 22-11-3-7 9-7-9-9 4Z" />
      </g>

      <path d="M118 300 286 106 352 176 404 132 532 300Z" fill="url(#pl-main)" />
      <path d="M286 106l38 46-20-7-18 22-18-22-24 9Z" fill="#f2f9ff" />
      <path d="M404 132l28 34-16-6-12 16-14-16-18 8Z" fill="#eef7ff" opacity="0.92" />

      <path
        d="M0 286c46-14 92-16 138-4 40-12 82-12 122 2 44-14 88-14 132 0 44-10 88-8 128 4 32-8 64-6 96 2v30H0Z"
        fill="url(#pl-forest)"
      />
      <g fill="#1f3f28" opacity="0.85">
        <path d="M52 286l10-26 10 26Z" />
        <path d="M86 288l12-30 12 30Z" />
        <path d="M128 286l9-22 9 22Z" />
        <path d="M196 288l11-26 11 26Z" />
        <path d="M256 286l10-24 10 24Z" />
        <path d="M330 288l12-28 12 28Z" />
        <path d="M402 286l10-24 10 24Z" />
        <path d="M472 288l11-26 11 26Z" />
        <path d="M536 286l10-22 10 22Z" />
      </g>

      <path d="M0 300h616v66H0Z" fill="url(#pl-lake)" />
      <g fill="#1e5478" opacity="0.28" filter="url(#pl-soft-sm)">
        <path d="M270 302h80l-8 58h-64Z" />
        <path d="M382 302h46l-4 44h-38Z" />
      </g>
      <g fill="#e8f7ff" opacity="0.55">
        <rect x="66" y="316" width="52" height="2.5" rx="1.2" />
        <rect x="150" y="330" width="34" height="2" rx="1" />
        <rect x="240" y="312" width="44" height="2.5" rx="1.2" />
        <rect x="330" y="336" width="30" height="2" rx="1" />
        <rect x="420" y="318" width="48" height="2.5" rx="1.2" />
        <rect x="500" y="342" width="36" height="2" rx="1" />
      </g>

      <g>
        <path d="M440 340V222a75 75 0 0 1 150 0v118h-42V226a33 33 0 0 0-66 0v114Z" fill="url(#pl-stone)" />
        <g clipPath="url(#pl-arch)" stroke="#5c646d" strokeWidth="1.4" opacity="0.55">
          <path d="M430 238h170M430 256h170M430 274h170M430 292h170M430 310h170M430 328h170" />
          <path d="M446 222v118M466 222v118M486 222v118M506 222v118M526 222v118M546 222v118M566 222v118M586 222v118" opacity="0.55" />
        </g>
        <g clipPath="url(#pl-arch)" fill="#6f8f5a" opacity="0.45">
          <ellipse cx="452" cy="300" rx="14" ry="8" />
          <ellipse cx="576" cy="266" rx="12" ry="7" />
          <ellipse cx="470" cy="250" rx="9" ry="5" />
        </g>
        <path d="M532 222l16-14 20 6 10-10 22 18v6h-68Z" fill="url(#pl-sky)" />
        <path d="M440 340h42v6h-42ZM548 340h42v6h-42Z" fill="#4a525a" opacity="0.5" />
      </g>

      <path
        d="M0 344c60-16 120-16 180-2 58-14 118-14 176 2 56-12 112-10 168 2 34-6 64-4 92 4v55H0Z"
        fill="url(#pl-grass)"
      />
      <path
        d="M0 372c70-12 140-10 210 2 66-12 134-12 200 0 70-10 140-8 206 4v27H0Z"
        fill="#345f2b"
        opacity="0.55"
      />
      <path d="M300 405l16-58 14 2-10 56Z" fill="#c0ab84" opacity="0.75" />

      <g fill="#4a525a" opacity="0.35" filter="url(#pl-soft-sm)">
        <ellipse cx="510" cy="352" rx="72" ry="10" />
      </g>
      <g>
        <ellipse cx="66" cy="356" rx="34" ry="12" fill="#6d7a63" />
        <ellipse cx="96" cy="362" rx="22" ry="9" fill="#5c6854" />
        <ellipse cx="536" cy="366" rx="30" ry="11" fill="#6d7a63" />
      </g>

      <g>
        <path d="M34 362l16-64 16 64Z" fill="#2c5b3a" />
        <path d="M20 384l30-56 30 56Z" fill="#356b45" />
        <path d="M6 405l44-66 44 66Z" fill="#27523a" />
        <rect x="46" y="380" width="10" height="25" fill="#4b3826" />
      </g>
      <g>
        <path d="M560 372l14-52 14 52Z" fill="#2c5b3a" />
        <path d="M548 392l26-46 26 46Z" fill="#356b45" />
        <path d="M536 405l38-56 38 56Z" fill="#27523a" />
        <rect x="570" y="392" width="8" height="13" fill="#4b3826" />
      </g>

      <g fill="#ffe27a">
        <circle cx="196" cy="382" r="2.2" />
        <circle cx="214" cy="394" r="1.8" />
        <circle cx="168" cy="398" r="2" />
        <circle cx="372" cy="386" r="2.2" />
        <circle cx="392" cy="398" r="1.7" />
        <circle cx="342" cy="400" r="1.9" />
      </g>
      <g fill="#8fd06a" opacity="0.7">
        <path d="M184 390c4-8 8-8 12 0M204 400c4-7 8-7 12 0M360 394c4-8 8-8 12 0" stroke="#8fd06a" strokeWidth="2" fill="none" />
      </g>
    </svg>
  );
}

export function TemplateEmpty({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="te-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8d97a1" />
          <stop offset="1" stopColor="#c3ccd4" />
        </linearGradient>
        <linearGradient id="te-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7a838c" />
          <stop offset="1" stopColor="#3f454c" />
        </linearGradient>
        <filter id="te-soft"><feGaussianBlur stdDeviation="5" /></filter>
      </defs>
      <rect width="200" height="90" fill="url(#te-sky)" />
      <rect y="44" width="200" height="46" fill="url(#te-floor)" />
      <g stroke="#dce4ec" strokeWidth="1" opacity="0.35">
        <path d="M0 90 100 44M40 90 100 44M80 90 100 44M120 90 100 44M160 90 100 44M200 90 100 44" />
        <path d="M0 56h200M0 70h200M0 84h200" />
      </g>
      <path d="M0 44h200" stroke="#e6eef5" strokeWidth="1.4" opacity="0.8" />
      <circle cx="100" cy="44" r="34" fill="#ffffff" opacity="0.14" filter="url(#te-soft)" />
    </svg>
  );
}

export function TemplateCube({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="tc-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b1c21" />
          <stop offset="1" stopColor="#2a2c33" />
        </linearGradient>
        <linearGradient id="tc-left" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d7dbe1" />
          <stop offset="1" stopColor="#aeb4bd" />
        </linearGradient>
        <linearGradient id="tc-right" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b3b9c2" />
          <stop offset="1" stopColor="#8b929c" />
        </linearGradient>
        <filter id="tc-shadow"><feGaussianBlur stdDeviation="4" /></filter>
      </defs>
      <rect width="200" height="90" fill="url(#tc-bg)" />
      <ellipse cx="100" cy="74" rx="42" ry="10" fill="#000000" opacity="0.45" filter="url(#tc-shadow)" />
      <g>
        <path d="M100 24 138 44 100 64 62 44Z" fill="#f2f4f7" />
        <path d="M62 44 100 64v18L62 62Z" fill="url(#tc-left)" />
        <path d="M138 44 100 64v18l38-20Z" fill="url(#tc-right)" />
      </g>
      <ellipse cx="100" cy="30" rx="30" ry="12" fill="#ffffff" opacity="0.08" filter="url(#tc-shadow)" />
    </svg>
  );
}

export function TemplateScene2D({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="ts2-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#63b6ea" />
          <stop offset="1" stopColor="#cdeafa" />
        </linearGradient>
        <linearGradient id="ts2-hill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6aa851" />
          <stop offset="1" stopColor="#3f7a37" />
        </linearGradient>
      </defs>
      <rect width="200" height="90" fill="url(#ts2-sky)" />
      <g fill="#ffffff" opacity="0.9">
        <ellipse cx="46" cy="20" rx="22" ry="7" />
        <ellipse cx="150" cy="14" rx="18" ry="6" />
      </g>
      <path d="M0 58 54 24 92 52 128 30 200 66v24H0Z" fill="#9ab8cf" />
      <path d="M54 24l10 16-6-2-4 6-4-6-6 3Z" fill="#ffffff" opacity="0.9" />
      <path d="M0 66c30-14 60-14 90-2 34-12 70-10 110 2v24H0Z" fill="url(#ts2-hill)" />
      <g fill="#2f5f36">
        <path d="M40 74l8-30 8 30Z" />
        <path d="M34 82l14-26 14 26Z" />
        <path d="M154 72l8-28 8 28Z" />
        <path d="M148 82l14-26 14 26Z" />
      </g>
      <g fill="#4c3a26">
        <rect x="46" y="74" width="4" height="10" />
        <rect x="160" y="74" width="4" height="10" />
      </g>
      <path d="M88 90c8-12 16-12 24 0Z" fill="#c9b48a" opacity="0.8" />
    </svg>
  );
}

export function TemplateTorii({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="tt2-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f7d7e6" />
          <stop offset="1" stopColor="#f4c3d8" />
        </linearGradient>
        <linearGradient id="tt2-red" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#b23529" />
          <stop offset="0.5" stopColor="#e05744" />
          <stop offset="1" stopColor="#94281f" />
        </linearGradient>
      </defs>
      <rect width="200" height="90" fill="url(#tt2-sky)" />
      <g fill="#f9c6dd" opacity="0.9">
        <ellipse cx="26" cy="18" rx="30" ry="16" />
        <ellipse cx="66" cy="12" rx="24" ry="13" />
        <ellipse cx="172" cy="20" rx="28" ry="15" />
      </g>
      <g fill="#e79cc0">
        <ellipse cx="22" cy="30" rx="22" ry="10" />
        <ellipse cx="176" cy="34" rx="20" ry="10" />
      </g>
      <path d="M0 72c40-10 80-8 120-2 30-4 58-2 80 4v16H0Z" fill="#d99bb8" />
      <g>
        <rect x="76" y="34" width="7" height="42" fill="url(#tt2-red)" />
        <rect x="117" y="34" width="7" height="42" fill="url(#tt2-red)" />
        <rect x="66" y="28" width="68" height="5" rx="2" fill="url(#tt2-red)" />
        <path d="M62 26c14-4 26-5 38-5s24 1 38 5l-2 5c-12-3-24-4-36-4s-24 1-36 4Z" fill="#7e241e" />
        <rect x="70" y="40" width="60" height="4" rx="1.5" fill="url(#tt2-red)" />
      </g>
      <path d="M84 76h32l12 14H72Z" fill="#e8d5c4" />
      <g fill="#c98fae">
        <ellipse cx="52" cy="82" rx="18" ry="9" />
        <ellipse cx="150" cy="84" rx="20" ry="9" />
      </g>
    </svg>
  );
}

export const TEMPLATE_THUMBS = {
  empty: TemplateEmpty,
  cube: TemplateCube,
  scene2d: TemplateScene2D,
  torii: TemplateTorii,
} as const;

export type TemplateThumbId = keyof typeof TEMPLATE_THUMBS;

export function Preview2D({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 616 405" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="p2-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4fb3ea" />
          <stop offset="0.6" stopColor="#a8ddf7" />
          <stop offset="1" stopColor="#e4f6ff" />
        </linearGradient>
        <linearGradient id="p2-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fa8c9" />
          <stop offset="1" stopColor="#b9d4e6" />
        </linearGradient>
        <linearGradient id="p2-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6cb45c" />
          <stop offset="1" stopColor="#4c9448" />
        </linearGradient>
        <linearGradient id="p2-front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4f9a49" />
          <stop offset="1" stopColor="#356f35" />
        </linearGradient>
        <filter id="p2-soft"><feGaussianBlur stdDeviation="2" /></filter>
      </defs>
      <rect width="616" height="405" fill="url(#p2-sky)" />
      <circle cx="120" cy="82" r="46" fill="#fff2b0" opacity="0.95" />
      <circle cx="120" cy="82" r="66" fill="#fff2b0" opacity="0.25" filter="url(#p2-soft)" />
      <g fill="#ffffff" opacity="0.92" filter="url(#p2-soft)">
        <ellipse cx="210" cy="74" rx="58" ry="20" />
        <ellipse cx="262" cy="64" rx="40" ry="16" />
        <ellipse cx="430" cy="58" rx="54" ry="18" />
        <ellipse cx="482" cy="48" rx="34" ry="13" />
        <ellipse cx="560" cy="92" rx="44" ry="15" />
      </g>
      <g fill="#cfe6f6" opacity="0.7" filter="url(#p2-soft)">
        <ellipse cx="210" cy="90" rx="50" ry="9" />
        <ellipse cx="430" cy="72" rx="46" ry="8" />
      </g>

      <path d="M0 236 74 132 140 208 214 104 288 200 356 138 430 214 500 150 568 208 616 178v90H0Z" fill="url(#p2-far)" />
      <g fill="#f4fbff">
        <path d="M214 104l26 32-15-5-11 14-11-14-13 6Z" />
        <path d="M356 138l22 28-13-4-9 12-9-12-11 5Z" />
        <path d="M500 150l20 26-12-4-8 11-8-11-10 4Z" />
      </g>

      <path d="M0 258c60-24 118-24 178-6 56-20 116-18 174 2 58-18 116-16 172 2 32-10 62-8 92 2v76H0Z" fill="url(#p2-mid)" />
      <path d="M0 300c70-18 138-16 206 2 62-16 128-14 192 0 76-12 148-8 218 4v66H0Z" fill="url(#p2-front)" />

      <g>
        <rect x="350" y="244" width="66" height="48" fill="#f0e3c8" />
        <path d="M342 246 383 214 424 246Z" fill="#c8553f" />
        <rect x="374" y="266" width="16" height="26" fill="#6d4b2f" />
        <rect x="356" y="256" width="12" height="12" fill="#8fc9e8" />
        <rect x="398" y="256" width="12" height="12" fill="#8fc9e8" />
        <rect x="404" y="224" width="8" height="18" fill="#a86a4c" />
      </g>

      <g>
        <path d="M120 318l14-58 14 58Z" fill="#2f6b3f" />
        <path d="M106 336l28-52 28 52Z" fill="#3c7f4a" />
        <path d="M92 354l42-64 42 64Z" fill="#2b6039" />
        <rect x="128" y="348" width="12" height="22" fill="#5b4128" />
      </g>
      <g>
        <path d="M470 330l12-48 12 48Z" fill="#2f6b3f" />
        <path d="M458 346l24-44 24 44Z" fill="#3c7f4a" />
        <path d="M446 362l36-56 36 56Z" fill="#2b6039" />
        <rect x="476" y="356" width="10" height="20" fill="#5b4128" />
      </g>
      <g fill="#2f6b3f" opacity="0.9">
        <path d="M232 336l10-38 10 38Z" />
        <path d="M222 350l20-36 20 36Z" />
        <path d="M548 340l9-32 9 32Z" />
        <path d="M540 352l17-30 17 30Z" />
      </g>

      <path d="M0 360c80-16 160-14 240 0 80-12 160-10 240 2 60-8 110-6 136 0v43H0Z" fill="#2f6b31" opacity="0.5" />
      <path d="M300 405l8-30h20l10 30Z" fill="#d8c49a" opacity="0.7" />
      <g fill="#ffe27a">
        <circle cx="182" cy="372" r="2.4" />
        <circle cx="202" cy="386" r="1.8" />
        <circle cx="160" cy="390" r="2" />
        <circle cx="392" cy="380" r="2.2" />
        <circle cx="414" cy="392" r="1.7" />
      </g>
      <g stroke="#9ad673" strokeWidth="2" fill="none" opacity="0.8">
        <path d="M170 386c4-8 8-8 12 0M384 394c4-7 8-7 12 0M270 386c4-8 8-8 12 0" />
      </g>
    </svg>
  );
}
