import type { AwardTier } from '../utils/honorInsights';

const CORNER_TRANSFORMS: Record<'tl' | 'tr' | 'bl' | 'br', string> = {
  tl: '',
  tr: 'translate(24 0) scale(-1 1)',
  bl: 'translate(0 24) scale(1 -1)',
  br: 'translate(24 24) scale(-1 -1)',
};

export function CornerFiligree({
  position,
  className = '',
}: {
  position: 'tl' | 'tr' | 'bl' | 'br';
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none h-5 w-5 select-none ${className}`}
    >
      <g transform={CORNER_TRANSFORMS[position]}>
        <path
          d="M 2.5 18.5 V 4.5 A 2 2 0 0 1 4.5 2.5 H 18.5"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M 6 14 V 7.5 A 1.5 1.5 0 0 1 7.5 6 H 14"
          stroke="currentColor"
          strokeWidth="0.9"
          strokeLinecap="round"
          opacity="0.65"
        />
        <path
          d="M 9.5 7.7 L 11.3 9.5 L 9.5 11.3 L 7.7 9.5 Z"
          fill="currentColor"
          opacity="0.75"
        />
        <circle cx="18.5" cy="2.5" r="1" fill="currentColor" opacity="0.8" />
        <circle cx="2.5" cy="18.5" r="1" fill="currentColor" opacity="0.8" />
      </g>
    </svg>
  );
}

function buildRosettePath(cx: number, cy: number, baseR: number, amp: number, petals: number): string {
  const steps = 144;
  const parts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const r = baseR + amp * Math.cos(petals * theta);
    const x = cx + r * Math.cos(theta);
    const y = cy + r * Math.sin(theta);
    parts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `${parts.join(' ')} Z`;
}

const WATERMARK_ROSETTE_PATH = buildRosettePath(80, 80, 62, 4.5, 12);

const LAUREL_LEAVES: { x: number; y: number; rot: number; scale?: number }[] = [
  { x: 64, y: 121, rot: -55, scale: 0.86 },
  { x: 51, y: 112, rot: -38, scale: 0.94 },
  { x: 42, y: 98, rot: -20, scale: 1 },
  { x: 38, y: 82, rot: -4, scale: 1.02 },
  { x: 41, y: 66, rot: 14, scale: 0.98 },
  { x: 49, y: 51, rot: 32, scale: 0.92 },
  { x: 61, y: 40, rot: 48, scale: 0.84 },
];

export function LaurelCrestWatermark({ className = '' }: { className?: string }) {
  const renderBranch = () => (
    <g>
      <path
        d="M 76 128 C 46 116, 33 88, 41 62 C 46 47, 56 38, 68 33"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {LAUREL_LEAVES.map((leaf, idx) => (
        <g
          key={idx}
          transform={`translate(${leaf.x} ${leaf.y}) rotate(${leaf.rot}) scale(${leaf.scale ?? 1})`}
        >
          <path
            d="M 0 0 C -5 -3.5, -7 -10, -2 -14 C 3 -10, 4.5 -3.5, 0 0 Z"
            stroke="currentColor"
            strokeWidth="1.15"
            fill="currentColor"
            fillOpacity="0.16"
          />
          <path
            d="M 0 0 C 5 -2, 8.5 -7.5, 5.5 -12.5 C 1 -10, -1.5 -4.5, 0 0 Z"
            stroke="currentColor"
            strokeWidth="1.05"
            fill="currentColor"
            fillOpacity="0.1"
          />
        </g>
      ))}
    </g>
  );

  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <path d={WATERMARK_ROSETTE_PATH} stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
      <circle
        cx="80"
        cy="80"
        r="52"
        stroke="currentColor"
        strokeWidth="0.8"
        strokeDasharray="3 4"
        opacity="0.5"
      />
      {renderBranch()}
      <g transform="translate(160 0) scale(-1 1)">{renderBranch()}</g>
      {/* Top 5-point star */}
      <path
        d="M 80 18 L 82.6 24.2 L 89.2 24.8 L 84.2 29.2 L 85.7 35.8 L 80 32.3 L 74.3 35.8 L 75.8 29.2 L 70.8 24.8 L 77.4 24.2 Z"
        fill="currentColor"
        opacity="0.65"
      />
      {/* Center diamond emblem */}
      <path
        d="M 80 65 L 91 80 L 80 95 L 69 80 Z"
        stroke="currentColor"
        strokeWidth="1.2"
        opacity="0.55"
      />
      <path d="M 80 72 L 86 80 L 80 88 L 74 80 Z" fill="currentColor" opacity="0.28" />
    </svg>
  );
}

const MEDAL_PALETTES: Record<
  AwardTier,
  {
    glyph: string;
    ribbonOuter: string;
    ribbonInner: string;
    discFill: string;
    ringStroke: string;
    innerRing: string;
    bevel: string;
    textFill: string;
  }
> = {
  1: {
    glyph: '一',
    ribbonOuter: 'fill-amber-600/80 dark:fill-amber-500/55',
    ribbonInner: 'fill-amber-700/75 dark:fill-amber-400/40',
    discFill: 'fill-amber-50 dark:fill-amber-500/20',
    ringStroke: 'stroke-amber-500/90 dark:stroke-amber-400/75',
    innerRing: 'stroke-amber-600/45 dark:stroke-amber-300/45',
    bevel: 'stroke-white/80 dark:stroke-amber-200/35',
    textFill: 'fill-amber-900 dark:fill-amber-200',
  },
  2: {
    glyph: '二',
    ribbonOuter: 'fill-slate-500/75 dark:fill-slate-400/50',
    ribbonInner: 'fill-slate-600/70 dark:fill-slate-300/35',
    discFill: 'fill-slate-50 dark:fill-slate-400/20',
    ringStroke: 'stroke-slate-400/90 dark:stroke-slate-300/70',
    innerRing: 'stroke-slate-500/40 dark:stroke-slate-200/40',
    bevel: 'stroke-white/85 dark:stroke-white/30',
    textFill: 'fill-slate-700 dark:fill-slate-100',
  },
  3: {
    glyph: '三',
    ribbonOuter: 'fill-orange-700/75 dark:fill-orange-500/50',
    ribbonInner: 'fill-orange-800/70 dark:fill-orange-400/35',
    discFill: 'fill-orange-50 dark:fill-orange-500/20',
    ringStroke: 'stroke-orange-500/85 dark:stroke-orange-400/70',
    innerRing: 'stroke-orange-600/45 dark:stroke-orange-300/45',
    bevel: 'stroke-white/80 dark:stroke-orange-200/30',
    textFill: 'fill-orange-900 dark:fill-orange-200',
  },
  0: {
    glyph: '奖',
    ribbonOuter: 'fill-stone-400/70 dark:fill-white/25',
    ribbonInner: 'fill-stone-500/65 dark:fill-white/15',
    discFill: 'fill-stone-50 dark:fill-white/10',
    ringStroke: 'stroke-stone-400/80 dark:stroke-white/30',
    innerRing: 'stroke-stone-500/35 dark:stroke-white/25',
    bevel: 'stroke-white/75 dark:stroke-white/20',
    textFill: 'fill-stone-700 dark:fill-slate-200',
  },
};

const MEDAL_SIZES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-[38px] w-8',
  md: 'h-[44px] w-[38px]',
  lg: 'h-[52px] w-11',
};

export function MedalBadge({
  tier,
  size = 'md',
  className = '',
}: {
  tier: AwardTier;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const p = MEDAL_PALETTES[tier];

  return (
    <svg
      viewBox="0 0 40 46"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 select-none ${MEDAL_SIZES[size]} ${className}`}
    >
      {/* Symmetric V-notched ribbon tails */}
      <path d="M 12.5 27 L 8.5 44 L 14.5 40.5 L 19.2 44.5 L 20 29 Z" className={p.ribbonOuter} />
      <path d="M 27.5 27 L 31.5 44 L 25.5 40.5 L 20.8 44.5 L 20 29 Z" className={p.ribbonInner} />

      {/* Medallion body */}
      <circle cx="20" cy="18.5" r="14.5" strokeWidth="1.6" className={`${p.discFill} ${p.ringStroke}`} />
      <circle
        cx="20"
        cy="18.5"
        r="11.2"
        strokeWidth="0.9"
        strokeDasharray="2.2 1.8"
        className={p.innerRing}
      />
      {/* Upper subtle metallic highlight arc */}
      <path
        d="M 11.2 12.2 A 10.8 10.8 0 0 1 28.8 12.2"
        strokeWidth="1.1"
        strokeLinecap="round"
        className={p.bevel}
      />
      {/* Serif rank glyph */}
      <text
        x="20"
        y="19.3"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="13.5"
        fontWeight="700"
        className={`font-serif ${p.textFill}`}
      >
        {p.glyph}
      </text>
    </svg>
  );
}

export function OrnamentalDivider({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-2.5 ${className}`} aria-hidden="true">
      <span className="h-px max-w-[96px] flex-1 bg-gradient-to-r from-transparent to-slate-300/90 dark:to-white/15" />
      <svg viewBox="0 0 36 10" fill="none" className="h-2.5 w-9 shrink-0 text-amber-600/70 dark:text-amber-400/60">
        <circle cx="5" cy="5" r="1.4" fill="currentColor" opacity="0.65" />
        <path d="M 18 1 L 22 5 L 18 9 L 14 5 Z" fill="currentColor" />
        <circle cx="31" cy="5" r="1.4" fill="currentColor" opacity="0.65" />
      </svg>
      <span className="h-px max-w-[96px] flex-1 bg-gradient-to-l from-transparent to-slate-300/90 dark:to-white/15" />
    </div>
  );
}

export function LaurelMiniMark({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className={`h-4 w-4 shrink-0 select-none ${className}`}
    >
      <path
        d="M 8.5 16.5 C 4.5 14.5, 3.2 10.5, 5.2 6.8"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M 11.5 16.5 C 15.5 14.5, 16.8 10.5, 14.8 6.8"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path d="M 5.6 13.5 C 3.4 13, 2.8 11.2, 4.3 10.2 C 5.5 11.2, 6 12.5, 5.6 13.5 Z" fill="currentColor" opacity="0.7" />
      <path d="M 14.4 13.5 C 16.6 13, 17.2 11.2, 15.7 10.2 C 14.5 11.2, 14 12.5, 14.4 13.5 Z" fill="currentColor" opacity="0.7" />
      <path d="M 5 9.2 C 3.2 8.2, 3.4 6.2, 5.1 5.8 C 5.9 7, 5.8 8.3, 5 9.2 Z" fill="currentColor" opacity="0.7" />
      <path d="M 15 9.2 C 16.8 8.2, 16.6 6.2, 14.9 5.8 C 14.1 7, 14.2 8.3, 15 9.2 Z" fill="currentColor" opacity="0.7" />
      <path
        d="M 10 3.2 L 11.3 6.5 L 14.6 7.8 L 11.3 9.1 L 10 12.4 L 8.7 9.1 L 5.4 7.8 L 8.7 6.5 Z"
        fill="currentColor"
      />
    </svg>
  );
}
