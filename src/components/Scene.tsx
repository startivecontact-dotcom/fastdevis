/** Le métro aérien devant les toits de Paris. Le centre du dessin est ce qu'on voit sur un téléphone. */
const FAR = [
  [0, 70], [46, 96], [88, 62], [130, 118], [168, 84], [214, 104], [262, 70], [306, 88], [820, 92], [862, 138], [892, 112], [934, 150], [976, 96], [1016, 124], [1062, 84], [1104, 110], [1150, 72],
]
const BLOCKS = [
  [-10, 104, 74], [96, 86, 88], [184, 120, 70], [306, 92, 82], [400, 108, 66], [510, 84, 80], [596, 74, 62], [764, 96, 78], [862, 118, 68], [982, 90, 86], [1074, 134, 72],
]
const BASE = 250

function Block({ x, w, h, i }: { x: number; w: number; h: number; i: number }) {
  const top = BASE - h
  const cols = Math.floor((w - 12) / 16)
  const gap = (w - cols * 8) / (cols + 1)
  return (
    <g>
      <path d={`M${x} ${top}l7-17q1-3 4-3h${w - 22}q3 0 4 3l7 17z`} fill="var(--roof)" />
      <rect x={x + w * 0.24} y={top - 29} width="9" height="14" fill="var(--wall2)" />
      <rect x={x + w * 0.66} y={top - 27} width="13" height="12" fill="var(--wall2)" />
      <rect x={x} y={top} width={w} height={h} fill={i % 2 ? 'var(--wall)' : 'var(--wall2)'} />
      <rect x={x - 2} y={top - 2} width={w + 4} height="4" fill="var(--wall)" />
      {Array.from({ length: cols }, (_, c) =>
        [0, 1, 2].map((r) => (
          <rect key={`${c}${r}`} x={x + gap + c * (8 + gap)} y={top + 9 + r * 20} width="8" height="13" rx="1" fill={(c * 3 + r * 5 + i) % 4 ? 'var(--pane)' : 'var(--lit)'} />
        )),
      )}
    </g>
  )
}

function Car({ x, cab }: { x: number; cab?: boolean }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d={cab ? 'M0 0h122q22 0 28 26l2 16H0z' : 'M0 0h148v42H0z'} fill="var(--train)" />
      <path d={cab ? 'M0 30h149l3 12H0z' : 'M0 30h148v12H0z'} fill="var(--livery)" />
      {[10, 58, 106].map((d, i) => (cab && i === 2 ? null : <rect key={d} x={d} y="6" width="26" height="32" rx="2" fill="var(--door)" />))}
      {[13, 24, 61, 72, 109, 120].map((w, i) => (cab && i > 3 ? null : <rect key={w} x={w} y="9" width="9" height="15" rx="1.5" fill="var(--glass)" />))}
      {[39, 87].map((w) => (
        <rect key={w} x={w} y="9" width="16" height="14" rx="2" fill="var(--glass)" />
      ))}
      {cab && <path d="M112 7h9q16 1 21 19h-30z" fill="var(--glass)" />}
      {cab && <circle cx="145" cy="34" r="2.6" fill="var(--lamp)" />}
      <rect x="14" y="42" width="30" height="4" fill="var(--under)" />
      <rect x="98" y="42" width="30" height="4" fill="var(--under)" />
    </g>
  )
}

export function Scene() {
  return (
    <svg className="scene" viewBox="0 0 1200 330" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--sky1)" />
          <stop offset="1" stopColor="var(--sky2)" />
        </linearGradient>
      </defs>
      <rect width="1200" height="330" fill="url(#sky)" />
      <g fill="var(--cloud)">
        <path d="M120 74q4-18 24-16 10-20 32-12 14 5 14 18 18-2 20 10z" />
        <path d="M880 58q3-14 19-12 8-16 26-10 11 4 11 14 14-1 16 8z" />
        <path d="M596 128q3-11 15-10 7-13 21-8 9 3 9 12 11-1 13 6z" />
      </g>
      <g fill="var(--far)">
        {FAR.map(([x, h]) => (
          <rect key={x} x={x} y={BASE - h} width="34" height={h} />
        ))}
        <path d="M404 250q50-54 110-54t120 54z" />
        <path d="M480 206v-22q0-24 17-30l3-9 3 9q17 6 17 30v22zM462 206v-14q0-11 8-14 8 3 8 14v14zM522 206v-14q0-11 8-14 8 3 8 14v14z" />
      </g>
      <g fill="none" stroke="var(--tower)" strokeLinecap="round">
        <path d="M727 88q-4 88-37 162M727 88q4 88 37 162" strokeWidth="7" />
        <path d="M727 72v20" strokeWidth="4" />
        <path d="M708 196h38M717 152h20" strokeWidth="7" />
        <path d="M706 238q21-32 42 0" strokeWidth="5" />
        <path d="M712 192l24-36M742 192l-24-36M719 148l13-34M735 148l-13-34" strokeWidth="2.5" />
      </g>
      {BLOCKS.map(([x, w, h], i) => (
        <Block key={x} x={x} w={w} h={h} i={i} />
      ))}
      <g className="rame">
        <g transform="translate(0 200)">
          <Car x={18} />
          <Car x={170} />
          <Car x={322} />
          <Car x={474} />
          <Car x={626} cab />
        </g>
      </g>
      <rect y="246" width="1200" height="8" fill="var(--steel)" />
      <rect y="272" width="1200" height="6" fill="var(--steel)" />
      <path d={Array.from({ length: 50 }, (_, i) => `M${i * 24} 254l12 18 12-18`).join('')} fill="none" stroke="var(--steel)" strokeWidth="3" />
      {Array.from({ length: 9 }, (_, i) => (
        <g key={i} fill="var(--steel2)">
          <rect x={i * 144 + 18} y="278" width="14" height="60" />
          <rect x={i * 144 + 8} y="278" width="34" height="8" />
        </g>
      ))}
    </svg>
  )
}
