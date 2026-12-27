// Compact illustrated assets for LogicCraft components: conventional
// (distinctive-shape) logic gate symbols and icon tiles for inputs, sensors
// and outputs, coloured by category.
import {
  AppWindow, Bell, BellRing, CarFront, Cctv, Candy, CircleDot, CloudRain, CreditCard, DoorOpen, Droplets, Ear, Fan, FerrisWheel,
  Flame, Footprints, Gauge, Heater, KeyRound, Keyboard, LampWallDown, Lightbulb, Lock, Moon, Package, PanelTop, Radar, Shield,
  ShowerHead, Siren, Sprout, Sun, Thermometer, Timer, ToggleLeft, TrafficCone, TriangleAlert, Tv, Users, Warehouse, Waves,
  Weight, Wind, Zap, type LucideIcon,
} from 'lucide-react';
import { COMPONENTS } from '../model';

export const ICONS: Record<string, LucideIcon> = {
  switch: ToggleLeft, button: CircleDot, armed: Shield, keypad: Keyboard, rfid: CreditCard, timer: Timer,
  ldr: Moon, light: Sun, pir: Footprints, proximity: Radar, sound: Ear, thermo: Thermometer, pressure: Weight,
  doorsensor: DoorOpen, window: AppWindow, smoke: Flame, rain: CloudRain, water: Waves, moisture: Sprout, beam: Zap,
  seatbelt: CarFront, occupancy: Users,
  lamp: Lightbulb, led: CircleDot, streetlight: LampWallDown, buzzer: Bell, siren: Siren, fan: Fan, motor: Gauge,
  door: DoorOpen, autodoor: PanelTop, vent: Wind, smartwindow: AppWindow, pump: Droplets, sprinkler: ShowerHead,
  heater: Heater, traffic: TrafficCone, crossing: Footprints, garage: Warehouse, conveyor: Package, display: TriangleAlert,
  lock: Lock, tv: Tv, camera: Cctv, dispenser: Candy, ride: FerrisWheel, warning: TriangleAlert, chime: BellRing, key: KeyRound,
};

export const CATEGORY_COLOUR: Record<string, string> = {
  input: '#2563eb',
  sensor: '#0891b2',
  gate: '#7c3aed',
  output: '#d97706',
};

/** Gate symbol drawn in an 80 × 56 box with inputs on the left and the output on the right. */
export function GateSymbol({ type, on = false, className = '' }: { type: string; on?: boolean; className?: string }) {
  const body = `lg-gate-body${on ? ' on' : ''} ${className}`;
  const inputs = COMPONENTS[type]?.inputs.length ?? 2;
  const ys = inputs === 1 ? [28] : [56 / 3, (56 * 2) / 3];
  const bubble = type === 'nand' || type === 'nor' || type === 'xnor' || type === 'not';
  const orLike = type === 'or' || type === 'nor' || type === 'xor' || type === 'xnor';
  const end = type === 'not' ? 58 : orLike ? 64 : 62;
  // The body is drawn a little narrower than the box so the output always has
  // a clear lead between the gate (or its NOT bubble) and the connection pin.
  const k = 0.85;
  return (
    <g>
      <line className="lg-lead" x1={(bubble ? end + 10 : end) * k} y1={28} x2={80} y2={28} />
      <g transform={`scale(${k},1)`}>
      {ys.map((y) => (
        <line key={y} className="lg-lead" x1={0} y1={y} x2={orLike ? 18 : 14} y2={y} />
      ))}
      {(type === 'and' || type === 'nand') && <path className={body} d="M14,6 H40 A22,22 0 0 1 40,50 H14 Z" />}
      {orLike && (
        <>
          {(type === 'xor' || type === 'xnor') && <path className="lg-gate-line" d="M6,6 Q20,28 6,50" />}
          <path className={body} d="M12,6 Q26,28 12,50 Q46,50 64,28 Q46,6 12,6 Z" />
        </>
      )}
      {type === 'not' && <path className={body} d="M16,8 L58,28 L16,48 Z" />}
      </g>
      {/* The NOT bubble stays a true circle (drawn outside the narrowing). */}
      {bubble && <circle className={`${body} lg-bubble`} cx={end * k + 5} cy={28} r={5} />}
    </g>
  );
}

/** Library tile: a coloured rounded square with the component's icon or gate symbol. */
export function AssetTile({ type, size = 34 }: { type: string; size?: number }) {
  const t = COMPONENTS[type];
  if (t?.kind === 'gate')
    return (
      <svg viewBox="0 0 80 56" width={size * 1.3} height={size} aria-hidden="true" className="lg-tile gate">
        <GateSymbol type={type} />
      </svg>
    );
  const Icon = ICONS[type] ?? CircleDot;
  const colour = CATEGORY_COLOUR[t?.kind ?? 'input'];
  return (
    <span className="lg-tile" style={{ width: size, height: size, background: `color-mix(in srgb, ${colour} 14%, transparent)`, color: colour }} aria-hidden="true">
      <Icon size={size * 0.56} strokeWidth={2.1} />
    </span>
  );
}
