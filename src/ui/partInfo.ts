// Hover card content for a component on the board: what it is, which upgrade put it there, what it does,
// and two or three live numbers for the resource it stands for. Pure function of the game state, so the
// card in BoardView stays a thin view. Metric rows follow progressive disclosure: a resource the player
// has not discovered yet (system panel) shows no numbers here either.

import { snapshotOf, statsOf } from '../core/game/engine.ts';
import { resourceRows, RESOURCE_NAMES, type ResourceRow, type Status } from '../core/game/diagnostics.ts';
import type { GameState } from '../core/game/state.ts';
import type { Snapshot, Stats } from '../core/sim/model.ts';
import { fmtBytes, fmtByteRate, fmtHz, fmtMHz, fmtPct, fmtPower, fmtTemp } from '../core/format.ts';
import { UPGRADE_BY_ID } from '../core/content/upgrades.ts';
import { coolerOf, partFor, type Layout, type Part } from '../render/layout.ts';
import { t } from '../i18n/index.ts';
import { upgradeLevelName } from '../i18n/log.ts';
import { n, platformLine } from './helpers.ts';

export type Tone = Status | 'info';
export interface InfoRow { label: string; value: string; tone?: Tone; dot?: Tone }
export interface PartInfo {
  title: string;
  source: string;            // the upgrade (and level) that put the part on the board, or "base equipment"
  role: string;              // one line: what it does
  rows: InfoRow[];
  note: string | null;       // a state worth calling out (link on standby)
  bottleneck: string | null; // the part stands for the binding resource
}

type Kind = keyof typeof t.part.kinds;
type Metric = 'cpu' | 'thermal' | 'cooling' | 'memory' | 'membw' | 'flash' | 'comms' | 'power' | 'accel' | 'sensors' | 'tasks'
  | 'nodes' | 'reliability' | 'clock' | 'dvfs' | 'leds';
interface Spec { kind: Kind; up?: string | null; metrics: Metric[] }

const POWER: Metric[] = ['power'];

/** What a board part is, by its layout id. Null for parts that get no card. */
function specOf(p: Part, l: Layout, lv: (id: string) => number): Spec | null {
  if (p === l.core) {
    const up = p.id === 'asic' ? 'custom_asic' : p.id === 'soc' ? 'hp_soc' : p.id === 'mcu-dual' ? 'dual_core'
      : p.id === 'mcu-m7' ? 'mcu_m7' : p.id === 'mcu-m4' ? 'mcu_32bit' : null;
    return { kind: 'cpu', up, metrics: ['cpu', 'thermal', 'cooling'] };
  }
  const id = p.id;
  if (id.startsWith('sensor-')) return { kind: 'sensor', metrics: ['sensors'] };
  if (id.startsWith('node-')) return { kind: 'node', up: 'node_expansion', metrics: ['nodes'] };
  const ps = lv('power_supply') > 0 ? 'power_supply' : null;
  switch (id) {
    case 'crystal': return { kind: 'crystal', metrics: ['clock'] };
    case 'usb-serial': return { kind: 'usbserial', up: lv('uart_upgrade') ? 'uart_upgrade' : null, metrics: ['comms'] };
    case 'uart': return { kind: 'uart', up: lv('uart_upgrade') ? 'uart_upgrade' : null, metrics: ['comms'] };
    case 'spi-gateway': return { kind: 'spi', up: 'spi_link', metrics: ['comms'] };
    case 'can': return { kind: 'can', up: 'can_bus', metrics: ['comms'] };
    case 'ethernet': return { kind: 'ethernet', up: 'ethernet', metrics: ['comms'] };
    case 'interconnect': return { kind: 'interconnect', up: 'hs_interconnect', metrics: ['comms'] };
    case 'phy': return { kind: 'phy', up: 'ethernet', metrics: [] };
    case 'offload': return { kind: 'offload', up: 'comm_offload', metrics: [] };
    case 'io-controller': return { kind: 'io', up: 'dedicated_controller', metrics: [] };
    case 'tcxo': return { kind: 'tcxo', up: 'time_sync', metrics: ['nodes'] };
    case 'leds': return { kind: 'leds', metrics: ['leds'] };
    case 'watchdog': return { kind: 'watchdog', up: 'watchdog_timer', metrics: ['reliability'] };
    case 'sram': return { kind: 'sram', up: 'sram_expansion', metrics: ['memory'] };
    case 'flash': return { kind: 'flash', up: 'flash_expansion', metrics: ['flash'] };
    case 'emmc': return { kind: 'emmc', up: 'flash_expansion', metrics: ['flash'] };
    case 'sdram': return { kind: 'sdram', up: 'external_memory', metrics: ['memory', 'membw'] };
    case 'ddr-a': case 'ddr-b': return { kind: 'ddr', up: 'ddr_memory', metrics: ['memory', 'membw'] };
    case 'hbm-a': case 'hbm-b': return { kind: 'hbm', up: 'hbm_memory', metrics: ['membw'] };
    case 'ecc': return { kind: 'ecc', up: 'ecc_memory', metrics: ['reliability'] };
    case 'ldo': return { kind: 'ldo', up: ps, metrics: POWER };
    case 'jack': return { kind: 'jack', up: ps, metrics: POWER };
    case 'buck': return { kind: 'buck', up: lv('power_distribution') && !ps ? 'power_distribution' : ps, metrics: POWER };
    case 'bulk-cap': return { kind: 'bulkcap', up: ps, metrics: POWER };
    case 'power-in': return { kind: 'powerin', up: 'power_distribution', metrics: POWER };
    case 'pmic': return { kind: 'pmic', up: 'power_management', metrics: POWER };
    case 'vrm': return { kind: 'vrm', up: 'voltage_regulator', metrics: POWER };
    case 'dvfs': return { kind: 'dvfs', up: 'dynamic_clock_scaling', metrics: ['dvfs'] };
    case 'heat-sink': return { kind: 'heatsink', up: 'heat_sink', metrics: ['thermal'] };
    case 'heat-sink-2': return { kind: 'heatsink', up: 'advanced_heat_sink', metrics: ['thermal'] };
    case 'fan': return { kind: 'fan', up: 'active_cooling', metrics: ['thermal'] };
    case 'cold-plate': return { kind: 'coldplate', up: 'liquid_cooling', metrics: ['thermal'] };
    case 'radiator': return { kind: 'radiator', up: 'liquid_cooling', metrics: ['thermal'] };
    case 'swd': return { kind: 'swd', metrics: [] };
    case 'sensor-hub': return { kind: 'hub', up: 'sensor_hub', metrics: ['sensors'] };
    case 'adc': return { kind: 'adc', up: lv('sampling_hs') ? 'sampling_hs' : 'high_speed_adc', metrics: ['sensors'] };
    case 'backup-mcu': return { kind: 'backup', up: 'redundant_controller', metrics: ['reliability'] };
    case 'dsp': return { kind: 'dsp', up: 'dsp_coprocessor', metrics: ['accel'] };
    case 'fpga': return { kind: 'fpga', up: 'fpga_fabric', metrics: ['accel'] };
    case 'npu': return { kind: 'npu', up: lv('npu_scaling') ? 'npu_scaling' : 'npu', metrics: ['accel'] };
    case 'camera': return { kind: 'camera', up: 'vision_pipeline', metrics: [] };
    case 'trace-display': return { kind: 'trace', up: 'rtos', metrics: ['tasks'] };
    case 'backplane': return { kind: 'backplane', up: 'node_expansion', metrics: ['nodes'] };
    default: return null;
  }
}

const pct = (ratio: number) => t.percent(ratio >= 10 ? Math.round(ratio * 100).toLocaleString('en-US') : String(Math.round(ratio * 100)));
const LINKS = new Set(['usb-serial', 'uart', 'spi-gateway', 'can', 'ethernet', 'interconnect']);

export function partInfo(state: GameState, l: Layout, p: Part, snap: Snapshot = snapshotOf(state), stats: Stats = statsOf(state)): PartInfo | null {
  const lv = (id: string) => state.levels[id] ?? 0;
  const spec = specOf(p, l, lv);
  if (!spec) return null;
  const [name, role] = t.part.kinds[spec.kind];
  const R = t.part.rows;
  const res = new Map<string, ResourceRow>(resourceRows(state, snap, stats).map((r) => [r.key, r]));
  const rows: InfoRow[] = [];
  const standby = LINKS.has(p.id) && p !== l.link;

  for (const m of spec.metrics) {
    switch (m) {
      case 'cpu': {
        const r = res.get('cpu');
        if (r) rows.push({ label: R.load, value: pct(r.ratio), tone: r.status });
        const limited = snap.limitReason === 'power' ? t.diag.cappingClock : snap.limitReason === 'thermal' ? t.diag.throttling : null;
        rows.push({
          label: R.clock,
          value: `${fmtMHz(snap.fEffMHz)}${snap.cores > 1 ? ` ${t.part.cores(snap.cores)}` : ''}${limited ? ` (${limited})` : ''}`,
          tone: limited ? 'warn' : undefined,
        });
        break;
      }
      case 'thermal': {
        const r = res.get('thermal');
        if (r) rows.push({ label: R.temp, value: `${fmtTemp(snap.tempC)} / ${fmtTemp(stats['th.maxC'])}`, tone: r.status });
        break;
      }
      case 'cooling': {
        const c = coolerOf(l);
        const kind = c?.kind === 'fan' ? 'fan' : c?.kind === 'coldplate' ? 'coldplate' : c ? 'heatsink' : null;
        if (kind) rows.push({ label: R.cooling, value: t.part.kinds[kind][0] });
        break;
      }
      case 'memory': {
        const r = res.get('memory');
        if (r) rows.push({ label: R.ram, value: `${fmtBytes(snap.ramDemandB)} / ${fmtBytes(snap.ramCapB)}`, tone: r.status });
        break;
      }
      case 'membw': {
        const r = res.get('membw');
        if (r) rows.push({ label: R.memBus, value: `${pct(r.ratio)} · ${fmtByteRate(snap.memBwBps)}`, tone: r.status });
        break;
      }
      case 'flash': {
        const r = res.get('flash');
        if (r) rows.push({ label: R.flash, value: `${fmtBytes(snap.flashUsedKB * 1024)} / ${fmtBytes(snap.flashCapKB * 1024)}`, tone: r.status });
        break;
      }
      case 'comms': {
        const r = res.get('comms');
        if (r && !standby) {
          rows.push({ label: R.bus, value: pct(r.ratio), tone: r.status });
          rows.push({ label: R.bandwidth, value: fmtByteRate(snap.linkBps) });
        }
        break;
      }
      case 'power': {
        const r = res.get('power');
        if (r) rows.push({ label: R.power, value: `${fmtPower(snap.powermW)} / ${fmtPower(snap.supplymW)}`, tone: r.status });
        break;
      }
      case 'accel': {
        const r = res.get('accel');
        if (r) rows.push({ label: R.accel, value: pct(r.ratio), tone: r.status });
        break;
      }
      case 'sensors': {
        const count = Math.round(stats['wl.sensors']);
        rows.push({ label: R.sensors, value: snap.nodes > 1 ? `${count} × ${snap.nodes}` : String(count) });
        rows.push({ label: R.sampling, value: fmtHz(stats['wl.sampleHz']) });
        rows.push({ label: R.demand, value: `${n(state, snap.demand)} ${t.units.ops}` });
        break;
      }
      case 'tasks':
        rows.push({ label: R.tasks, value: String(Math.round(stats['wl.tasks'])) });
        rows.push({ label: R.misses, value: fmtPct(snap.missRate, 1), tone: snap.missRate > 0.1 ? 'next' : snap.missRate > 0.03 ? 'warn' : undefined });
        break;
      case 'nodes':
        rows.push({ label: R.nodes, value: String(snap.nodes) });
        if (snap.nodes * snap.cores > 1) rows.push({ label: R.parEff, value: pct(snap.parEff) });
        break;
      case 'reliability': {
        const r = res.get('reliability');
        if (r) rows.push({ label: R.reliability, value: fmtPct(snap.reliability, 1), tone: r.status });
        break;
      }
      case 'clock':
        rows.push({ label: R.clock, value: fmtMHz(snap.fNomMHz) });
        break;
      case 'dvfs':
        rows.push({ label: R.clock, value: `${fmtMHz(snap.fEffMHz)} / ${fmtMHz(snap.fNomMHz)}`, tone: snap.limitReason !== 'none' ? 'warn' : undefined });
        break;
      case 'leds': {
        const L = t.part.leds;
        rows.push({ label: 'PWR', value: L.pwr, dot: 'ok' }, { label: 'HB', value: L.hb, dot: 'info' });
        if (p.v === 4) rows.push({ label: 'TX', value: L.tx, dot: 'warn' });
        rows.push({ label: 'ERR', value: L.err, dot: 'bad' });
        break;
      }
    }
  }

  const title = spec.kind === 'cpu' ? platformLine(state, snap, stats).chip
    : spec.kind === 'sensor' ? t.part.sensors[p.v % 8]
    : spec.kind === 'node' ? `${name} ${p.id.slice(5)}`
    : name;
  const upLevel = spec.up ? lv(spec.up) : 0;
  const source = spec.up && upLevel > 0 && UPGRADE_BY_ID[spec.up] ? upgradeLevelName(spec.up, upLevel) : t.part.base;
  const binding = snap.binding;
  // The cooling stack answers as the processor, so a thermal bottleneck drawn on the cooler shows on its card.
  const bp = binding ? partFor(l, binding) : null;
  const flagged = bp !== null && (bp === p || (p === l.core && bp === coolerOf(l)));
  const bottleneck = flagged && binding ? t.part.bottleneck(RESOURCE_NAMES[binding]) : null;
  return { title, source, role, rows, note: standby ? t.part.standby : null, bottleneck };
}
