// The saved, pupil-editable state of a virtual network. Runtime state
// (MAC tables, ARP caches, event log) lives in the Simulator, not here.

export type DeviceKind =
  | 'pc'
  | 'laptop'
  | 'phone'
  | 'printer'
  | 'server'
  | 'switch'
  | 'hub'
  | 'router'
  | 'ap';

export type Iface = {
  id: string;
  /** Port name shown to pupils, e.g. Fa0/1 or Gi0/0. */
  name: string;
  mac: string;
  ip?: string;
  mask?: string;
  enabled: boolean;
  /** Wireless client interface or access point radio. */
  wireless?: boolean;
  /** WAN interface on a router (shown in its own group). */
  wan?: boolean;
};

export type Route = { network: string; mask: string; nextHop: string };

export type WebPage = { path: string; title: string; body: string };

export type DnsRecord = { name: string; ip: string };

/** Synthetic file. Contents are plain text and are never executed. */
/** Folders in a device's own (fictional) file system. */
export const LOCAL_FOLDERS = [
  'Desktop',
  'Documents',
  'Downloads',
  'Received Files',
] as const;
export type LocalFolder = (typeof LOCAL_FOLDERS)[number];

/**
 * A synthetic text file. Files are data only and are never executed.
 * `from` records a file that really arrived over the simulated network.
 */
export type VFile = {
  name: string;
  text: string;
  /** Local folder (default Documents). Not used inside shared folders. */
  folder?: LocalFolder;
  from?: { id: string; name: string; via?: 'FTP' | 'File sharing' };
};
export type SharedFolder = {
  name: string;
  files: VFile[];
  /** Read-only by default; read & write lets other devices add files. */
  access?: 'read' | 'readwrite';
};
export type FileSharing = { enabled: boolean; folders: SharedFolder[] };

/** A fictional email message. Text only, never executed. */
export type Mail = {
  id: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  /** How a client received it (IMAP leaves it on the server, POP3 removes it). */
  via?: 'IMAP' | 'POP3';
};
export type Mailbox = { user: string; password: string; mail: Mail[] };
/** Mail server: SMTP sends and relays, IMAP and POP3 let clients read mailboxes. */
export type MailService = {
  enabled: boolean;
  /** Addresses this server is responsible for, e.g. office.example. */
  domain: string;
  smtp: boolean;
  imap: boolean;
  pop3: boolean;
  mailboxes: Mailbox[];
};
/** A client's email account settings and its local copy of messages. */
export type EmailAccount = {
  address: string;
  password: string;
  /** Mail server name or IP address. */
  server: string;
  incoming: 'IMAP' | 'POP3';
  inbox: Mail[];
  sent: Mail[];
};
/** Simplified FTP server: one folder, accounts, optional uploads. */
export type FtpService = {
  enabled: boolean;
  users: { user: string; password: string }[];
  allowUpload: boolean;
  files: VFile[];
};

export type Services = {
  http?: { enabled: boolean; pages: WebPage[] };
  https?: { enabled: boolean };
  dns?: { enabled: boolean; records: DnsRecord[] };
  mail?: MailService;
  ftp?: FtpService;
};

export type WirelessClient = { ssid: string; password: string };
export type WirelessAp = {
  ssid: string;
  security: 'open' | 'wpa2' | 'wpa3';
  password: string;
  enabled: boolean;
};

export type Device = {
  id: string;
  kind: DeviceKind;
  name: string;
  x: number;
  y: number;
  powered: boolean;
  ifaces: Iface[];
  /** End devices and servers. */
  gateway?: string;
  dns?: string;
  /** Routers. */
  routes?: Route[];
  /** Simulated forwarding policy for traffic crossing this router. */
  blockedPorts?: number[];
  services?: Services;
  /** Laptop/phone wireless profile. */
  wifi?: WirelessClient;
  /** Access point settings. */
  ap?: WirelessAp;
  /** Files on this device (its Documents folder). */
  files?: VFile[];
  /** Email client settings (computers and phones). */
  email?: EmailAccount;
  /** Folders this device shares with others (peer-to-peer or file server). */
  sharing?: FileSharing;
  /** Management address of a switch or access point (optional). */
  mgmt?: { ip: string; mask: string; gateway?: string; mac: string };
};

export type LinkEnd = { device: string; iface: string };
export type Link = { id: string; a: LinkEnd; b: LinkEnd; up: boolean };

export type Zone = {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'lan' | 'wan';
};

export type Topology = {
  version: 1;
  devices: Device[];
  links: Link[];
  zones: Zone[];
  study?: {
    runs: string[];
    answer?: string;
  };
};

export type Layers = {
  application?: { protocol: string; summary: string; data?: string };
  transport?: {
    protocol: 'TCP' | 'UDP';
    srcPort: number;
    dstPort: number;
    flags?: string;
    seq?: number;
    ack?: number;
  };
  internet?: {
    protocol: 'IP' | 'ARP';
    src: string;
    dst: string;
    ttl?: number;
    icmp?: string;
  };
  link?: { src: string; dst: string; medium: 'Ethernet' | 'Wi-Fi' };
};

export type EventKind =
  | 'frame-sent'
  | 'frame-dropped'
  | 'mac-learned'
  | 'frame-flooded'
  | 'frame-forwarded'
  | 'arp-request'
  | 'arp-reply'
  | 'packet-routed'
  | 'route-unavailable'
  | 'packet-delivered'
  | 'packet-dropped'
  | 'dns-request'
  | 'dns-response'
  | 'tcp-segment'
  | 'http-request'
  | 'http-response'
  | 'wireless-accepted'
  | 'wireless-rejected'
  | 'file-request'
  | 'file-response'
  | 'info'
  | 'error'
  | 'complete';

export type SimEvent = {
  id: number;
  /** Simulated milliseconds since the action started. */
  t: number;
  kind: EventKind;
  /** Device where the event happens. */
  at: string;
  /** Link travelled (frame events only), for the animation renderer. */
  link?: string;
  /** Direction of travel along the link. */
  from?: string;
  to?: string;
  protocol: string;
  status: 'ok' | 'warn' | 'fail';
  message: string;
  layers?: Layers;
  /** Ports highlighted at a switch or router for this event. */
  ports?: string[];
};
