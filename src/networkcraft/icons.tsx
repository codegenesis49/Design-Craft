// Device artwork for NetworkCraft. Devices use the shared ITCraft Lab
// hardware illustrations (original artwork, src/shared/assets/hardware.tsx)
// so they match CyberCraft. States are always paired with a text label and
// a shape badge (never colour alone).

import { Hardware, type HardwareAsset } from '../shared/assets/hardware';
import type { Device } from './engine/types';
import type { Preset } from './engine/devices';

/** The picture for a device follows what it does, not just its type. */
export function assetFor(d: Device): HardwareAsset {
  switch (d.kind) {
    case 'pc':
      return 'desktop';
    case 'laptop':
      return 'laptop';
    case 'phone':
      return 'phone';
    case 'printer':
      return 'printer';
    case 'switch':
      return 'switch';
    case 'hub':
      return 'hub';
    case 'router':
      return 'router';
    case 'ap':
      return 'ap';
    case 'server': {
      const s = d.services;
      if (s?.mail?.enabled && !s.http?.enabled && !s.dns?.enabled)
        return 'email-server';
      if (s?.dns?.enabled && !s.http?.enabled) return 'dns-server';
      if (s?.http?.enabled && !s.dns?.enabled) return 'web-server';
      if (d.sharing?.enabled && !s?.http?.enabled && !s?.dns?.enabled)
        return 'file-server';
      return 'server';
    }
  }
}

/** The library entry that best describes a device, for explanations. */
export function presetFor(d: Device): Preset {
  const a = assetFor(d);
  if (a === 'desktop') return 'pc';
  if (
    a === 'dns-server' ||
    a === 'web-server' ||
    a === 'file-server' ||
    a === 'email-server'
  )
    return a;
  if (d.services?.ftp?.enabled) return 'ftp-server';
  return d.kind;
}

export function DeviceArt({ device, size }: { device: Device; size: number }) {
  return <Hardware asset={assetFor(device)} size={size} />;
}

export const stateText = {
  ok: 'Online',
  warn: 'Check settings',
  fail: 'Unreachable',
  off: 'Switched off',
} as const;

/** Shape-coded state badge so status never relies on colour alone. */
export function StateBadge({
  state,
}: {
  state: 'ok' | 'warn' | 'fail' | 'off';
}) {
  const label = {
    ok: 'Online',
    warn: 'Check settings',
    fail: 'Unreachable',
    off: 'Switched off',
  }[state];
  return (
    <span className={`nc-state nc-state-${state}`} title={label}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        {state === 'ok' && (
          <path
            d="M2 6.5l2.5 2.5L10 3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
        )}
        {state === 'warn' && <path d="M6 1l5 10H1z" fill="currentColor" />}
        {state === 'fail' && (
          <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="2" />
        )}
        {state === 'off' && (
          <circle
            cx="6"
            cy="6"
            r="4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
        )}
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}
