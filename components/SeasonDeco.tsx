import type { ReactNode } from 'react';
import type { RealSeason } from '@/lib/season';
import { SEASON_TINT } from '@/lib/season';

// Тихі сезонні деталі в правому верхньому куті шапки. Нічого не перекривають і не рухаються
export function SeasonDeco({ season }: { season: RealSeason }) {
  const c = SEASON_TINT[season];

  const flake = (x: number, y: number, r: number) => (
    <g key={`${x}-${y}`} transform={`translate(${x} ${y})`} stroke={c} strokeWidth={r / 6} strokeLinecap="round">
      {[0, 60, 120].map((a) => <line key={a} x1="0" y1={-r} x2="0" y2={r} transform={`rotate(${a})`} />)}
    </g>
  );
  const leaf = (x: number, y: number, r: number, rot: number, fill: string) => (
    <path key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${rot})`} fill={fill}
          d={`M0 ${-r} C ${r * 0.9} ${-r * 0.4} ${r * 0.8} ${r * 0.6} 0 ${r} C ${-r * 0.8} ${r * 0.6} ${-r * 0.9} ${-r * 0.4} 0 ${-r}Z`} />
  );

  let body: ReactNode = null;
  if (season === 'winter') {
    body = <g opacity=".22">{[flake(140, 34, 14), flake(108, 70, 8), flake(152, 92, 6), flake(84, 26, 5), flake(126, 120, 4)]}</g>;
  } else if (season === 'spring') {
    body = <g opacity=".2">{[leaf(138, 40, 16, 30, c), leaf(112, 74, 10, -20, c), leaf(156, 96, 7, 60, c)]}</g>;
  } else if (season === 'autumn') {
    body = <g opacity=".24">{[leaf(140, 36, 15, 40, c), leaf(110, 78, 10, -35, '#D9A21E'), leaf(154, 104, 7, 80, c)]}</g>;
  } else {
    body = (
      <>
        <defs>
          <radialGradient id="seasonSun">
            <stop offset="0" stopColor={c} stopOpacity=".3" />
            <stop offset="1" stopColor={c} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="160" cy="10" r="110" fill="url(#seasonSun)" />
      </>
    );
  }

  return (
    <svg className="seasonDeco" viewBox="0 0 170 140" aria-hidden="true" focusable="false">
      {body}
    </svg>
  );
}