const stars = Array.from({ length: 70 }, (_, i) => {
  const x = (i * 137.508) % 1392;
  const y = (i * 71.31) % 150;
  const r = 0.5 + ((i * 37) % 10) / 12;
  const o = 0.18 + ((i * 53) % 10) / 14;
  return { x, y, r, o };
});

export function HeroScene({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1392 246"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hero-sky" x1="0" y1="0" x2="0.18" y2="1">
          <stop offset="0" stopColor="#02071a" />
          <stop offset="0.34" stopColor="#04102f" />
          <stop offset="0.58" stopColor="#0a2660" />
          <stop offset="0.8" stopColor="#1a4f9f" />
          <stop offset="1" stopColor="#2f74c6" />
        </linearGradient>
        <radialGradient id="hero-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#d9eaff" stopOpacity="0.72" />
          <stop offset="0.4" stopColor="#9cc4ff" stopOpacity="0.34" />
          <stop offset="1" stopColor="#4d86d8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="hero-moon" cx="0.42" cy="0.36" r="0.68">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.52" stopColor="#f4f9ff" />
          <stop offset="0.82" stopColor="#d3e5ff" />
          <stop offset="1" stopColor="#a9c8f0" />
        </radialGradient>
        <linearGradient id="hero-cloud" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#eef6ff" stopOpacity="0.86" />
          <stop offset="0.55" stopColor="#b6d2f8" stopOpacity="0.5" />
          <stop offset="1" stopColor="#6f9ede" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id="hero-cloud-2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfe4ff" stopOpacity="0.6" />
          <stop offset="1" stopColor="#5f92d8" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="hero-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0d2452" />
          <stop offset="1" stopColor="#061231" />
        </linearGradient>
        <linearGradient id="hero-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#050d24" />
          <stop offset="1" stopColor="#02050f" />
        </linearGradient>
        <linearGradient id="hero-castle" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a1a3d" />
          <stop offset="1" stopColor="#040b20" />
        </linearGradient>
        <linearGradient id="hero-bottom" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#02050f" stopOpacity="0" />
          <stop offset="1" stopColor="#01030a" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id="hero-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#02050f" stopOpacity="0.72" />
          <stop offset="0.42" stopColor="#02050f" stopOpacity="0.18" />
          <stop offset="1" stopColor="#02050f" stopOpacity="0" />
        </linearGradient>
        <filter id="hero-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
        <filter id="hero-soft-lg" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>

      <rect width="1392" height="246" fill="url(#hero-sky)" />

      {stars.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#dbe9ff" opacity={s.o} />
      ))}

      <circle cx="1108" cy="94" r="168" fill="url(#hero-glow)" />
      <circle cx="1108" cy="94" r="61" fill="url(#hero-moon)" />
      <circle cx="1087" cy="78" r="9" fill="#c3d9f6" opacity="0.35" />
      <circle cx="1122" cy="112" r="13" fill="#c3d9f6" opacity="0.28" />
      <circle cx="1136" cy="72" r="6" fill="#c3d9f6" opacity="0.3" />
      <circle cx="1094" cy="118" r="5" fill="#c3d9f6" opacity="0.26" />

      <g filter="url(#hero-soft-lg)">
        <path
          d="M900 118c22-18 46-19 64-6 12-22 44-28 66-12 18-14 46-8 54 10 24-4 40 8 38 22-18 10-52 12-86 8-38 6-82 4-112-2-16-2-24-10-24-20Z"
          fill="url(#hero-cloud)"
          opacity="0.55"
        />
        <path
          d="M1180 62c16-14 38-14 52-2 12-16 38-16 50 0 20-4 34 6 32 16-16 8-44 10-72 6-26 2-54 0-64-8-4-4-2-8 2-12Z"
          fill="url(#hero-cloud)"
          opacity="0.42"
        />
      </g>

      <g filter="url(#hero-soft)">
        <path
          d="M958 142c18-12 40-12 54-2 14-14 38-16 52-2 16-6 32 0 34 10-14 8-40 10-66 8-28 2-58 0-74-6-6-2-4-6 0-8Z"
          fill="url(#hero-cloud-2)"
          opacity="0.7"
        />
        <path
          d="M1046 176c26-10 56-8 74 2 12-8 30-6 34 4-12 8-40 12-70 10-22 0-42-4-48-10-3-3 2-5 10-6Z"
          fill="url(#hero-cloud-2)"
          opacity="0.55"
        />
      </g>

      <path
        d="M0 196c90-26 160-22 232-4 64-20 132-24 196-6 70-16 140-14 200 6 66-18 132-18 198 2 74-22 150-20 216 2 60-12 120-10 170 6v44H0Z"
        fill="url(#hero-far)"
        opacity="0.9"
      />

      <g fill="url(#hero-castle)">
        <path d="M902 210h228v-16H902Z" />
        <path d="M930 198h30v-40h-30Z" />
        <path d="M938 152l7-18 7 18Z" />
        <path d="M978 198h26v-58h-26Z" />
        <path d="M984 132l7-22 7 22Z" />
        <path d="M1016 198h48v-76h-48Z" />
        <path d="M1022 118l18-30 18 30Z" />
        <path d="M1036 92V76" stroke="#0a1a3d" strokeWidth="2" />
        <path d="M1076 198h28v-52h-28Z" />
        <path d="M1083 140l7-20 7 20Z" />
        <path d="M1112 198h24v-34h-24Z" />
        <path d="M1118 158l6-16 6 16Z" />
        <path d="M902 194h228v4H902Z" fill="#123066" opacity="0.55" />
      </g>
      <g fill="#8fd6ff" opacity="0.85">
        <rect x="1024" y="138" width="3" height="6" rx="1" />
        <rect x="1033" y="138" width="3" height="6" rx="1" />
        <rect x="1042" y="138" width="3" height="6" rx="1" />
        <rect x="1024" y="154" width="3" height="6" rx="1" />
        <rect x="1042" y="154" width="3" height="6" rx="1" />
        <rect x="984" y="158" width="3" height="5" rx="1" />
        <rect x="994" y="158" width="3" height="5" rx="1" />
        <rect x="1082" y="162" width="3" height="5" rx="1" />
        <rect x="1092" y="162" width="3" height="5" rx="1" />
      </g>
      <g fill="#ffd9a0" opacity="0.75">
        <rect x="1033" y="170" width="3" height="6" rx="1" />
        <rect x="1118" y="172" width="3" height="5" rx="1" />
        <rect x="938" y="172" width="3" height="5" rx="1" />
      </g>

      <path
        d="M0 214c110-22 210-16 300 2 92-18 190-20 280 0 96-20 200-18 292 2 88-16 180-16 260 0 66-8 132-6 180 4v24H0Z"
        fill="url(#hero-near)"
      />
      <path
        d="M0 224c140-14 300-10 430 4 160-12 330-12 490 2 150-10 310-10 472 2v14H0Z"
        fill="#02040d"
      />

      <g transform="translate(-258 -36) scale(1.2)">
        <g fill="#02050f">
          <path d="M1206 246c6-13 24-20 48-22l92-3c28 0 50 9 62 25Z" />
        </g>

        <g fill="none" stroke="#02050f" strokeLinecap="round" strokeLinejoin="round">
          <path d="M1306 157c8 8 12 20 11 33l-3 20" strokeWidth="23" />
          <path d="M1311 206c-13 5-29 2-43-10" strokeWidth="17" />
          <path d="M1268 196c-4 9-5 18-4 27" strokeWidth="14" />
          <path d="M1309 210c-9 3-17 1-24-6" strokeWidth="13" />
          <path d="M1285 204c-2 8-2 16 0 23" strokeWidth="12" />
          <path d="M1297 170c-9 6-18 12-27 12" strokeWidth="10" />
        </g>

        <g fill="#02050f">
          <ellipse cx="1319" cy="163" rx="12" ry="14" />
          <circle cx="1296" cy="145" r="14" />
          <path d="M1282 141l-7-13 11 7 1-14 7 11 6-13 3 14 10-8-5 16 10-3-8 13Z" />
          <circle cx="1262" cy="185" r="5.5" />
          <ellipse cx="1259" cy="227" rx="12" ry="5" />
          <ellipse cx="1285" cy="229" rx="10" ry="4.5" />
        </g>

        <path
          d="M1283 141c-4 2-6 6-6 10M1283 172c-6 6-10 13-11 21M1288 198c-5 1-10 0-14-3M1315 162c6 6 9 15 9 24"
          stroke="#5b8ed8"
          strokeWidth="1.4"
          opacity="0.5"
          fill="none"
          strokeLinecap="round"
        />

      </g>

      <g fill="#040c20" opacity="0.98" filter="url(#hero-soft)">
        <path d="M0 0h318c-20 14-46 18-70 32-20-10-44-2-58 12-20-10-42-6-56 8-22-10-46-8-64 4-18-8-36-4-52 6Z" />
        <ellipse cx="62" cy="14" rx="58" ry="26" />
        <ellipse cx="172" cy="4" rx="62" ry="28" />
        <ellipse cx="264" cy="20" rx="52" ry="24" />
      </g>
      <path
        d="M10 34c18-10 42-12 62-4M122 30c18-8 40-10 60-4M216 38c16-6 34-8 50-4"
        stroke="#16345f"
        strokeWidth="1.4"
        opacity="0.5"
        fill="none"
        strokeLinecap="round"
      />
        <g fill="#01030a" opacity="0.9">
          <path d="M1392 0v46c-26 6-50 4-72-4-22 8-48 6-66-4-18 6-38 4-52-4v-34Z" opacity="0.7" />
        </g>

        <rect width="1392" height="246" fill="url(#hero-shade)" />
        <rect y="150" width="1392" height="96" fill="url(#hero-bottom)" />
      </svg>
    );
  }

  export function ThumbCityDay({ className }: { className?: string }) {
    return (
      <svg className={className} viewBox="0 0 400 220" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cd-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#5cb4ee" />
            <stop offset="0.55" stopColor="#a9dcfa" />
            <stop offset="1" stopColor="#e8f6ff" />
          </linearGradient>
          <linearGradient id="cd-b1" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#8fb6d8" />
            <stop offset="0.5" stopColor="#b9d4e9" />
            <stop offset="1" stopColor="#7ea3c6" />
          </linearGradient>
          <linearGradient id="cd-b2" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#5f87ad" />
            <stop offset="0.55" stopColor="#93b5d3" />
            <stop offset="1" stopColor="#54779b" />
          </linearGradient>
          <linearGradient id="cd-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8fd2f2" />
            <stop offset="1" stopColor="#3f8fc4" />
          </linearGradient>
          <pattern id="cd-win" width="7" height="9" patternUnits="userSpaceOnUse">
            <rect width="3" height="4" rx="0.6" fill="#eaf7ff" opacity="0.75" />
          </pattern>
          <filter id="cd-blur"><feGaussianBlur stdDeviation="1.4" /></filter>
        </defs>
        <rect width="400" height="220" fill="url(#cd-sky)" />
        <circle cx="74" cy="46" r="46" fill="#ffffff" opacity="0.35" filter="url(#cd-blur)" />
        <g fill="#ffffff" opacity="0.85" filter="url(#cd-blur)">
          <ellipse cx="120" cy="44" rx="36" ry="12" />
          <ellipse cx="152" cy="38" rx="26" ry="10" />
          <ellipse cx="300" cy="66" rx="42" ry="12" />
          <ellipse cx="336" cy="60" rx="28" ry="9" />
        </g>
        <g fill="#9dc3de">
          <rect x="18" y="96" width="34" height="74" />
          <rect x="58" y="112" width="26" height="58" />
          <rect x="322" y="88" width="30" height="82" />
          <rect x="358" y="108" width="28" height="62" />
        </g>
        <g>
          <rect x="92" y="72" width="44" height="98" fill="url(#cd-b1)" />
          <rect x="92" y="72" width="44" height="98" fill="url(#cd-win)" opacity="0.55" />
          <rect x="142" y="94" width="34" height="76" fill="url(#cd-b2)" />
          <rect x="142" y="94" width="34" height="76" fill="url(#cd-win)" opacity="0.45" />
          <rect x="182" y="44" width="48" height="126" fill="url(#cd-b1)" />
          <rect x="182" y="44" width="48" height="126" fill="url(#cd-win)" opacity="0.6" />
          <rect x="188" y="30" width="36" height="16" fill="#a8c7e0" />
          <rect x="203" y="10" width="4" height="22" fill="#7fa3c2" />
          <rect x="236" y="84" width="38" height="86" fill="url(#cd-b2)" />
          <rect x="236" y="84" width="38" height="86" fill="url(#cd-win)" opacity="0.45" />
          <rect x="280" y="104" width="34" height="66" fill="url(#cd-b1)" />
          <rect x="280" y="104" width="34" height="66" fill="url(#cd-win)" opacity="0.5" />
        </g>
        <rect x="0" y="168" width="400" height="52" fill="url(#cd-water)" />
        <g fill="#cdeeff" opacity="0.5">
          <rect x="96" y="174" width="36" height="3" rx="1.5" />
          <rect x="186" y="180" width="40" height="3" rx="1.5" />
          <rect x="240" y="188" width="30" height="2.5" rx="1.2" />
          <rect x="150" y="192" width="26" height="2" rx="1" />
          <rect x="300" y="176" width="24" height="2.5" rx="1.2" />
        </g>
        <g fill="#6db35b">
          <path d="M0 162c26-8 54-10 82-4 24-8 54-6 76 4 20-6 40-4 54 2v14H0Z" />
          <path d="M270 164c30-8 66-8 96-2 14-4 26-2 34 2v12h-130Z" />
        </g>
        <g fill="#3f7f3c" opacity="0.7">
          <ellipse cx="30" cy="160" rx="12" ry="9" />
          <ellipse cx="52" cy="156" rx="9" ry="7" />
          <ellipse cx="348" cy="158" rx="12" ry="8" />
          <ellipse cx="372" cy="154" rx="9" ry="7" />
        </g>
      </svg>
    );
  }

  export function ThumbTorii({ className }: { className?: string }) {
    return (
      <svg className={className} viewBox="0 0 400 220" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="tt-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#eaf6d9" />
            <stop offset="0.5" stopColor="#cfe9b8" />
            <stop offset="1" stopColor="#a9d492" />
          </linearGradient>
          <radialGradient id="tt-light" cx="0.5" cy="0.4" r="0.6">
            <stop offset="0" stopColor="#fdffe9" stopOpacity="0.95" />
            <stop offset="0.55" stopColor="#e9f8c9" stopOpacity="0.4" />
            <stop offset="1" stopColor="#bfe2a0" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="tt-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7fb46a" />
            <stop offset="1" stopColor="#4d8a4a" />
          </linearGradient>
          <linearGradient id="tt-mid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4f8f48" />
            <stop offset="1" stopColor="#2f6637" />
          </linearGradient>
          <linearGradient id="tt-red" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#a52f27" />
            <stop offset="0.35" stopColor="#d8493a" />
            <stop offset="0.7" stopColor="#b23529" />
            <stop offset="1" stopColor="#7e241e" />
          </linearGradient>
          <linearGradient id="tt-path" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d9cdb4" />
            <stop offset="1" stopColor="#b7a98c" />
          </linearGradient>
          <filter id="tt-soft"><feGaussianBlur stdDeviation="1.6" /></filter>
        </defs>
        <rect width="400" height="220" fill="url(#tt-sky)" />
        <circle cx="200" cy="86" r="120" fill="url(#tt-light)" />
        <g fill="#8cbd74" filter="url(#tt-soft)">
          <ellipse cx="60" cy="30" rx="70" ry="44" />
          <ellipse cx="340" cy="26" rx="80" ry="46" />
          <ellipse cx="196" cy="10" rx="60" ry="30" />
        </g>
        <g fill="url(#tt-far)">
          <path d="M0 108c30-26 62-30 92-12 26-24 62-26 92-4 30-20 66-18 94 4 22-14 44-12 62 2v122H0Z" />
        </g>
        <g fill="url(#tt-mid)">
          <path d="M0 140c30-18 62-18 90-4 26-16 60-14 86 4 30-14 62-12 90 4 22-8 42-4 54 6v70H0Z" />
          <ellipse cx="46" cy="128" rx="46" ry="30" />
          <ellipse cx="356" cy="132" rx="50" ry="32" />
        </g>
        <g fill="#ffffff" opacity="0.16">
          <path d="M150 0 210 0 130 170 96 170Z" />
          <path d="M236 0 268 0 208 150 186 150Z" />
        </g>
        <g>
          <rect x="146" y="92" width="16" height="108" rx="3" fill="url(#tt-red)" />
          <rect x="238" y="92" width="16" height="108" rx="3" fill="url(#tt-red)" />
          <rect x="120" y="80" width="160" height="10" rx="4" fill="url(#tt-red)" />
          <path d="M112 76c28-10 58-12 88-12s60 2 88 12l-4 10c-28-8-56-10-84-10s-56 2-84 10Z" fill="#6d1f1a" />
          <rect x="130" y="104" width="140" height="8" rx="3" fill="url(#tt-red)" />
          <rect x="192" y="92" width="16" height="24" rx="2" fill="#7e241e" />
          <rect x="188" y="114" width="24" height="6" rx="2" fill="#d8493a" />
        </g>
        <path d="M160 200h80l34 20H126Z" fill="url(#tt-path)" />
        <g fill="#cfc1a3" opacity="0.85">
          <path d="M168 188h64l4 6h-72Z" />
          <path d="M160 200h80l6 6h-92Z" />
        </g>
        <g fill="#2c5e34">
          <ellipse cx="70" cy="196" rx="54" ry="30" />
          <ellipse cx="336" cy="198" rx="58" ry="32" />
          <ellipse cx="126" cy="212" rx="40" ry="20" />
          <ellipse cx="286" cy="214" rx="44" ry="20" />
        </g>
        <g fill="#78b45e" opacity="0.85">
          <ellipse cx="54" cy="186" rx="24" ry="14" />
          <ellipse cx="350" cy="188" rx="26" ry="15" />
          <ellipse cx="104" cy="204" rx="18" ry="10" />
        </g>
        <g fill="#ffd98a" opacity="0.5" filter="url(#tt-soft)">
          <circle cx="188" cy="122" r="4" />
          <circle cx="226" cy="138" r="3" />
          <circle cx="204" cy="164" r="3.5" />
        </g>
      </svg>
    );
  }

  export function ThumbClassroom({ className }: { className?: string }) {
    return (
      <svg className={className} viewBox="0 0 400 220" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="tc-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d9c2a4" />
            <stop offset="1" stopColor="#b99c7c" />
          </linearGradient>
          <linearGradient id="tc-floor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#b98c5f" />
            <stop offset="1" stopColor="#8d623c" />
          </linearGradient>
          <linearGradient id="tc-window" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#eaf8ff" />
            <stop offset="0.6" stopColor="#bfe6fb" />
            <stop offset="1" stopColor="#9fd2ef" />
          </linearGradient>
          <linearGradient id="tc-board" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#33544a" />
            <stop offset="1" stopColor="#24413a" />
          </linearGradient>
          <linearGradient id="tc-desk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d9a86e" />
            <stop offset="1" stopColor="#9c6c3f" />
          </linearGradient>
          <linearGradient id="tc-sun" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff4cf" stopOpacity="0.85" />
            <stop offset="1" stopColor="#ffe9b0" stopOpacity="0" />
          </linearGradient>
          <filter id="tc-blur"><feGaussianBlur stdDeviation="2" /></filter>
        </defs>
        <rect width="400" height="220" fill="url(#tc-wall)" />
        <rect y="150" width="400" height="70" fill="url(#tc-floor)" />
        <g>
          <rect x="228" y="26" width="146" height="112" rx="4" fill="#6b5238" />
          <rect x="234" y="32" width="134" height="100" fill="url(#tc-window)" />
          <g fill="#e8f9ff" opacity="0.9" filter="url(#tc-blur)">
            <ellipse cx="286" cy="58" rx="22" ry="9" />
            <ellipse cx="334" cy="76" rx="26" ry="10" />
          </g>
          <g fill="#6b5238">
            <rect x="298" y="32" width="6" height="100" />
            <rect x="234" y="78" width="134" height="6" />
          </g>
          <rect x="222" y="138" width="158" height="8" rx="2" fill="#7d6042" />
        </g>
        <g>
          <rect x="22" y="30" width="176" height="96" rx="5" fill="#4a3a2a" />
          <rect x="28" y="36" width="164" height="84" fill="url(#tc-board)" />
          <g stroke="#dfe8d8" strokeWidth="1.6" opacity="0.6" strokeLinecap="round">
            <path d="M44 58h54M44 70h38M44 82h62" />
            <path d="M126 54c10 8 10 20 0 28" fill="none" />
            <path d="M150 60h28M150 72h20" />
            <path d="M44 100h84" />
          </g>
          <rect x="24" y="126" width="172" height="6" rx="2" fill="#6b5238" />
          <rect x="42" y="132" width="26" height="4" rx="2" fill="#e8e0d0" />
          <rect x="76" y="132" width="18" height="4" rx="2" fill="#f0c96a" />
        </g>
        <path d="M232 150 398 150 400 220 190 220Z" fill="url(#tc-sun)" filter="url(#tc-blur)" />
        <g>
          <g fill="url(#tc-desk)">
            <rect x="34" y="158" width="96" height="9" rx="2" />
            <rect x="42" y="167" width="6" height="26" fill="#7b5430" />
            <rect x="116" y="167" width="6" height="26" fill="#7b5430" />
            <rect x="150" y="148" width="104" height="9" rx="2" />
            <rect x="158" y="157" width="6" height="30" fill="#7b5430" />
            <rect x="240" y="157" width="6" height="30" fill="#7b5430" />
            <rect x="278" y="162" width="96" height="10" rx="2" />
            <rect x="286" y="172" width="6" height="28" fill="#7b5430" />
            <rect x="360" y="172" width="6" height="28" fill="#7b5430" />
          </g>
          <g fill="#b07c4c">
            <rect x="58" y="140" width="34" height="18" rx="2" />
            <rect x="180" y="130" width="38" height="18" rx="2" />
            <rect x="308" y="144" width="34" height="18" rx="2" />
          </g>
          <g fill="#8a5c34">
            <rect x="64" y="176" width="34" height="5" rx="2" />
            <rect x="188" y="168" width="34" height="5" rx="2" />
            <rect x="314" y="180" width="30" height="5" rx="2" />
          </g>
        </g>
        <g fill="#fff6d8" opacity="0.55" filter="url(#tc-blur)">
          <circle cx="248" cy="60" r="2.2" />
          <circle cx="272" cy="88" r="1.8" />
          <circle cx="316" cy="52" r="1.6" />
          <circle cx="338" cy="112" r="2" />
        </g>
      </svg>
    );
  }

  export function ThumbCityNight({ className }: { className?: string }) {
    return (
      <svg className={className} viewBox="0 0 400 220" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="cn-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#140d38" />
            <stop offset="0.55" stopColor="#3a2a72" />
            <stop offset="1" stopColor="#8a4c9a" />
          </linearGradient>
          <linearGradient id="cn-tower" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#241a4e" />
            <stop offset="1" stopColor="#120d2e" />
          </linearGradient>
          <linearGradient id="cn-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2a1b57" />
            <stop offset="1" stopColor="#120b2c" />
          </linearGradient>
          <radialGradient id="cn-halo" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ff9de2" stopOpacity="0.5" />
            <stop offset="1" stopColor="#ff9de2" stopOpacity="0" />
          </radialGradient>
          <pattern id="cn-win" width="6" height="7" patternUnits="userSpaceOnUse">
            <rect width="2" height="2.6" fill="#8ef0ff" opacity="0.8" />
            <rect x="3" width="1.4" height="2.6" fill="#ff9de2" opacity="0.55" />
          </pattern>
          <filter id="cn-blur"><feGaussianBlur stdDeviation="2.4" /></filter>
        </defs>
        <rect width="400" height="220" fill="url(#cn-sky)" />
        <g fill="#e6d9ff">
          {Array.from({ length: 26 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 97.3) % 400}
              cy={(i * 41.7) % 96}
              r={i % 4 === 0 ? 1.1 : 0.7}
              opacity={0.3 + ((i * 7) % 5) / 10}
            />
          ))}
        </g>
        <circle cx="322" cy="44" r="16" fill="#ffe9f7" opacity="0.9" />
        <circle cx="322" cy="44" r="34" fill="url(#cn-halo)" />
        <circle cx="86" cy="120" r="66" fill="url(#cn-halo)" opacity="0.7" />
        <g fill="url(#cn-tower)">
          <rect x="14" y="120" width="28" height="58" />
          <rect x="50" y="102" width="34" height="76" />
          <rect x="92" y="132" width="26" height="46" />
          <rect x="126" y="88" width="42" height="90" />
          <rect x="176" y="118" width="30" height="60" />
          <rect x="214" y="72" width="46" height="106" />
          <rect x="268" y="108" width="32" height="70" />
          <rect x="308" y="94" width="38" height="84" />
          <rect x="354" y="124" width="30" height="54" />
        </g>
        <g opacity="0.85">
          <rect x="50" y="102" width="34" height="76" fill="url(#cn-win)" opacity="0.5" />
          <rect x="126" y="88" width="42" height="90" fill="url(#cn-win)" opacity="0.6" />
          <rect x="214" y="72" width="46" height="106" fill="url(#cn-win)" opacity="0.7" />
          <rect x="308" y="94" width="38" height="84" fill="url(#cn-win)" opacity="0.55" />
          <rect x="92" y="132" width="26" height="46" fill="url(#cn-win)" opacity="0.4" />
        </g>
        <g fill="#8ef0ff">
          <rect x="234" y="52" width="3" height="20" />
          <circle cx="235.5" cy="50" r="2.4" fill="#ff6b9d" />
          <rect x="330" y="76" width="2.6" height="18" />
          <circle cx="331.3" cy="74" r="2" fill="#8ef0ff" />
        </g>
        <rect x="0" y="178" width="400" height="42" fill="url(#cn-water)" />
        <g fill="#ff9de2" opacity="0.35">
          <rect x="228" y="184" width="18" height="2" rx="1" />
          <rect x="130" y="192" width="14" height="2" rx="1" />
          <rect x="310" y="188" width="12" height="2" rx="1" />
        </g>
        <g fill="#8ef0ff" opacity="0.3">
          <rect x="240" y="196" width="10" height="1.6" rx="0.8" />
          <rect x="58" y="186" width="12" height="1.6" rx="0.8" />
          <rect x="336" y="200" width="14" height="1.6" rx="0.8" />
        </g>
        <rect y="176" width="400" height="44" fill="#0a0619" opacity="0.35" />
        <g fill="#0a0619" opacity="0.5" filter="url(#cn-blur)">
          <ellipse cx="80" cy="212" rx="90" ry="18" />
          <ellipse cx="330" cy="216" rx="100" ry="20" />
        </g>
      </svg>
    );
  }

  export function NewsThumb({ className }: { className?: string }) {
    return (
      <svg className={className} viewBox="0 0 200 130" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="nt-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3f9fe0" />
            <stop offset="0.65" stopColor="#9fd9f6" />
            <stop offset="1" stopColor="#e8f7ff" />
          </linearGradient>
          <linearGradient id="nt-hill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8cc75f" />
            <stop offset="1" stopColor="#4e8f3e" />
          </linearGradient>
          <filter id="nt-blur"><feGaussianBlur stdDeviation="1.6" /></filter>
        </defs>
        <rect width="200" height="130" fill="url(#nt-sky)" />
        <circle cx="160" cy="26" r="26" fill="#ffffff" opacity="0.4" filter="url(#nt-blur)" />
        <g fill="#ffffff" opacity="0.9" filter="url(#nt-blur)">
          <ellipse cx="56" cy="32" rx="26" ry="9" />
          <ellipse cx="80" cy="26" rx="18" ry="7" />
          <ellipse cx="146" cy="52" rx="24" ry="7" />
        </g>
        <path d="M0 92c34-18 66-20 98-6 30-16 66-14 102 6v38H0Z" fill="url(#nt-hill)" />
        <path d="M0 106c30-12 62-12 92 0 34-12 72-10 108 4v20H0Z" fill="#3c7a35" />
        <g fill="#a8d97b" opacity="0.6">
          <ellipse cx="34" cy="100" rx="18" ry="6" />
          <ellipse cx="140" cy="104" rx="22" ry="7" />
        </g>
        <g fill="#ffffff" opacity="0.5">
          <circle cx="60" cy="112" r="1.4" />
          <circle cx="112" cy="118" r="1.2" />
          <circle cx="168" cy="110" r="1.5" />
        </g>
      </svg>
    );
  }
