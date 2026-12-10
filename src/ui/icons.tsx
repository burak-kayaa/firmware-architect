// Pixel icons on a 7×7 grid, drawn as crisp SVG rectangles so they match the pixel-art board.
// Each icon is rendered at an integer scale (2× = 14 px by default).

const ICONS = {
  ok: ['.......', '......#', '.....##', '#...##.', '##.##..', '.###...', '..#....'],
  warn: ['..###..', '.#..##.', '#...###', '#...###', '#.....#', '.#...#.', '..###..'],
  next: ['..###..', '.#.###.', '#..####', '#######', '#######', '.#####.', '..###..'],
  bad: ['..###..', '.#####.', '#######', '#.....#', '#######', '.#####.', '..###..'],
  workload: ['.......', '.##....', '#..#...', '#..#..#', '....#.#', '.....#.', '.......'],
  processing: ['.#.#.#.', '.#####.', '##...##', '.#.#.#.', '##...##', '.#####.', '.#.#.#.'],
  firmware: ['.##.##.', '.#...#.', '.#...#.', '#.....#', '.#...#.', '.#...#.', '.##.##.'],
  memory: ['.......', '#######', '#.#.#.#', '#######', '#######', '.#.#.#.', '.......'],
  communication: ['....#..', '#######', '....#..', '.......', '..#....', '#######', '..#....'],
  energy: ['...##..', '..##...', '.##....', '######.', '...##..', '..##...', '.##....'],
  cooling: ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'],
  reliability: ['#######', '#.....#', '#.....#', '#..#..#', '.#...#.', '..#.#..', '...#...'],
  acceleration: ['#..#...', '.#..#..', '..#..#.', '...#..#', '..#..#.', '.#..#..', '#..#...'],
  automation: ['...#...', '.#.#.#.', '..###..', '###.###', '..###..', '.#.#.#.', '...#...'],
  thermal: ['...#...', '..#.#..', '..#.#..', '..###..', '.#####.', '.#####.', '..###..'],
  membw: ['.......', '#######', '.......', '#######', '.......', '#######', '.......'],
  flash: ['#####..', '#....#.', '#.##..#', '#.....#', '#.##..#', '#.....#', '#######'],
  trophy: ['#######', '#.###.#', '.#####.', '..###..', '...#...', '..###..', '.#####.'],
  book: ['###.###', '#..#..#', '#..#..#', '#..#..#', '#..#..#', '###.###', '...#...'],
  layers: ['.......', '.#####.', '#.....#', '.#####.', '#.....#', '.#####.', '.......'],
  gear: ['..#.#..', '.#####.', '##...##', '.#...#.', '##...##', '.#####.', '..#.#..'],
  close: ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#'],
  alert: ['...#...', '..#.#..', '..#.#..', '.#.#.#.', '.#...#.', '#..#..#', '#######'],
  lock: ['..###..', '.#...#.', '.#...#.', '#######', '###.###', '###.###', '#######'],
  info: ['...#...', '.......', '..##...', '...#...', '...#...', '...#...', '..###..'],
  flask: ['..###..', '...#...', '...#...', '..#.#..', '.#...#.', '#.###.#', '#######'],
  star: ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'],
  open: ['...####', '.....##', '....#.#', '...#..#', '..#....', '.#.....', '#......'],
  pause: ['.......', '.##.##.', '.##.##.', '.##.##.', '.##.##.', '.##.##.', '.......'],
  play: ['.#.....', '.##....', '.###...', '.####..', '.###...', '.##....', '.#.....'],
  share: ['...#...', '..###..', '.#.#.#.', '...#...', '#..#..#', '#.....#', '#######'],
  probe: ['##...##', '##.#.##', '.#####.', '..###..', '.#####.', '##.#.##', '##...##'],
  dice: ['#######', '#.....#', '#.#.#.#', '#.....#', '#.#.#.#', '#.....#', '#######'],
  pin: ['..###..', '..###..', '..###..', '.#####.', '...#...', '...#...', '...#...'],
} as const;

export type IconName = keyof typeof ICONS;

/** The pixels of an icon, for canvases. */
export const iconRows = (name: IconName): readonly string[] => ICONS[name];

const paths = new Map<IconName, string>();
function pathOf(name: IconName): string {
  let d = paths.get(name);
  if (d) return d;
  d = '';
  ICONS[name].forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (row[x] !== '#') { x++; continue; }
      let w = 0;
      while (x + w < row.length && row[x + w] === '#') w++;
      d += `M${x} ${y}h${w}v1h-${w}z`;
      x += w;
    }
  });
  paths.set(name, d);
  return d;
}

export function Icon({ name, size = 14, class: cls, title }: { name: IconName; size?: number; class?: string; title?: string }) {
  return (
    <svg class={cls} width={size} height={size} viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden={title ? undefined : 'true'} role={title ? 'img' : undefined}>
      {title ? <title>{title}</title> : null}
      <path d={pathOf(name)} fill="currentColor" />
    </svg>
  );
}

/** Brand mark: a tiny DIP chip with a copper pin row. */
export function BrandMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true">
      <path d="M1 2h1v1H1zM1 5h1v1H1zM1 8h1v1H1zM9 2h1v1H9zM9 5h1v1H9zM9 8h1v1H9z" fill="#d9a441" />
      <path d="M2 1h7v9H2z" fill="#2b2b31" />
      <path d="M2 1h7v1H2z" fill="#3a3f4a" />
      <path d="M4 1h3v1H4z" fill="#1b1b1f" />
      <path d="M3 3h1v1H3z" fill="#3ddc84" />
    </svg>
  );
}

export const CATEGORY_ICON: Record<string, IconName> = {
  workload: 'workload', processing: 'processing', firmware: 'firmware', memory: 'memory', communication: 'communication',
  energy: 'energy', cooling: 'cooling', reliability: 'reliability', acceleration: 'acceleration', automation: 'automation',
};

export const RESOURCE_ICON: Record<string, IconName> = {
  cpu: 'processing', memory: 'memory', comms: 'communication', power: 'energy', thermal: 'thermal', membw: 'membw',
  accel: 'acceleration', flash: 'flash', reliability: 'reliability',
};

export const STATUS_ICON = { ok: 'ok', warn: 'warn', next: 'next', bad: 'bad' } as const;

export const CATEGORY_COLOR: Record<string, string> = {
  workload: '#39a0ff', processing: '#9b8cff', firmware: '#5fd3c6', memory: '#56ccf2', communication: '#8bd1ff',
  energy: '#f2c94c', cooling: '#7fb7ff', reliability: '#3ddc84', acceleration: '#ff9f1c', automation: '#d9a441',
};
