// Board palette (docs/ART_DIRECTION.md G.5.1). The UI imports MASK_COLORS for the colour swatches.

export const C = {
  mat: '#1a1d21', matDot: '#22262c',
  bb: '#e9e4d4', bbShade: '#c9c2ae', bbEdge: '#b3ab95', bbHole: '#8e8775', bbGroove: '#d6d0bd',
  railRed: '#d65a52', railBlue: '#4a78c9',
  copper: '#b87333', copperDark: '#8c5523', copperHi: '#d9a441', gold: '#d9a441', goldHi: '#ffd166',
  chip: '#2b2b31', chipDark: '#1b1b1f', chipHi: '#3a3f4a', pin: '#b8bcc4', pinDark: '#8e939b',
  etch: '#73737c',
  data: '#39a0ff', dataHi: '#8bd1ff', dma: '#5fd3c6',
  ok: '#3ddc84', warn: '#f2c94c', next: '#f2994a', bad: '#eb5757', info: '#56ccf2',
  heat: '#ff6b35', heatHi: '#ffb38a',
  alu: '#9aa3ae', aluDark: '#6b7280', aluHi: '#c9cfd6',
  npu: '#9b8cff', npuHi: '#c9c0ff', npuDark: '#3b3466',
  water: '#2b7ba8', waterHi: '#56ccf2',
  modBlue: '#1b4f8a', modBlueHi: '#2c6cb0', modBlueDark: '#12365e',
  white: '#e6e8eb', screen: '#08100c', screenEdge: '#2a2e36',
  substrate: '#2e3b2c', substrateHi: '#3d4d39',
  wires: ['#d65a52', '#f2c94c', '#3ddc84', '#4a78c9', '#f2994a', '#e6e8eb', '#9b8cff', '#56ccf2'],
} as const;

export interface Mask { mask: string; dark: string; trace: string; silk: string; edge: string; hi: string }

export const MASK_COLORS: Record<string, Mask> = {
  green: { mask: '#145a3e', dark: '#0f3d2e', trace: '#1f7a52', silk: '#dde5dc', edge: '#0b2e22', hi: '#1a6a49' },
  blue: { mask: '#1b4f8a', dark: '#12365e', trace: '#2c6cb0', silk: '#e6eef7', edge: '#0d2846', hi: '#225c9c' },
  black: { mask: '#1e2024', dark: '#141518', trace: '#30343b', silk: '#d9dce0', edge: '#0e0f11', hi: '#26292e' },
  red: { mask: '#8a1e24', dark: '#5e1418', trace: '#a8343a', silk: '#f2e4e4', edge: '#420e11', hi: '#9a272d' },
  purple: { mask: '#4b2a7a', dark: '#331c54', trace: '#61409a', silk: '#ede6f7', edge: '#24133d', hi: '#563389' },
  white: { mask: '#d8dce0', dark: '#b9bec4', trace: '#c3c8ce', silk: '#2b2b31', edge: '#9aa0a8', hi: '#e4e7ea' },
  gold: { mask: '#17171a', dark: '#0f0f11', trace: '#b88a2e', silk: '#ffd166', edge: '#08080a', hi: '#202024' },
};

/** Packet colours by value tier (G.6): raw samples are blue, valuable results gold. */
export const PACKET_TIERS = ['#39a0ff', '#8bd1ff', '#ffd166', '#ff9f1c'] as const;

export const TASK_COLORS = ['#39a0ff', '#3ddc84', '#f2c94c', '#9b8cff', '#ff9f1c', '#56ccf2'] as const;
