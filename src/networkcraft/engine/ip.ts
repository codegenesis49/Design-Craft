// IPv4 helpers. Everything here is pure so the simulator and the
// inspector forms share one definition of "valid".

export function parseIp(value: string | undefined): number | null {
  if (!value) return null;
  const parts = value.trim().split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    n = n * 256 + octet;
  }
  return n >>> 0;
}

export function formatIp(n: number) {
  return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export const isIp = (value: string | undefined) => parseIp(value) !== null;

/** Prefix length of a contiguous subnet mask, or null if it is not one. */
export function maskBits(mask: string | undefined): number | null {
  const n = parseIp(mask);
  if (n === null) return null;
  const inverted = ~n >>> 0;
  // A valid mask is ones followed by zeros, so its inverse + 1 is a power of 2.
  if ((inverted & (inverted + 1)) !== 0) return null;
  return 32 - Math.log2(inverted + 1);
}

export const isMask = (mask: string | undefined) => maskBits(mask) !== null;

export function prefixToMask(bits: number) {
  return formatIp(bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0);
}

export function networkOf(ip: string, mask: string): number | null {
  const a = parseIp(ip);
  const m = parseIp(mask);
  if (a === null || m === null || maskBits(mask) === null) return null;
  return (a & m) >>> 0;
}

export function inSubnet(ip: string, network: string, mask: string) {
  const a = networkOf(ip, mask);
  const b = networkOf(network, mask);
  return a !== null && a === b;
}

export function cidr(ip: string, mask: string) {
  const net = networkOf(ip, mask);
  return net === null ? '?' : `${formatIp(net)}/${maskBits(mask)}`;
}

/** Problems with a host address that make it unusable, in pupil language. */
export function hostAddressProblem(ip: string, mask: string): string | null {
  if (!isIp(ip)) return `${ip || '(blank)'} is not a valid IPv4 address.`;
  if (!isMask(mask)) return `${mask || '(blank)'} is not a valid subnet mask.`;
  const bits = maskBits(mask)!;
  if (bits >= 31) return null;
  const n = parseIp(ip)!;
  const net = networkOf(ip, mask)!;
  const broadcast = (net | (~parseIp(mask)! >>> 0)) >>> 0;
  if (n === net) return `${ip} is the network address of its subnet.`;
  if (n === broadcast) return `${ip} is the broadcast address of its subnet.`;
  return null;
}
