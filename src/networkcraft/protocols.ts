export type Protocol = {
  acronym: string;
  name: string;
  purpose: string;
  layer: 'Application' | 'Transport' | 'Internet' | 'Link';
  port?: string;
  example: string;
  compare?: string;
  level: 'core' | 'enrichment';
  /** Whether NetworkCraft simulates it yet. */
  simulated: boolean;
};

export const protocols: Protocol[] = [
  {
    acronym: 'HTTP',
    name: 'Hypertext Transfer Protocol',
    purpose:
      'Transfers web pages and other web resources between a browser and a web server.',
    layer: 'Application',
    port: 'TCP 80',
    example:
      'The browser sends GET /index.html and the server replies 200 OK with the page.',
    compare: 'HTTPS is HTTP protected by encryption (TLS).',
    level: 'core',
    simulated: true,
  },
  {
    acronym: 'HTTPS',
    name: 'Hypertext Transfer Protocol Secure',
    purpose: 'HTTP communication protected using TLS encryption.',
    layer: 'Application',
    port: 'TCP 443',
    example:
      'Logging in to a school portal: the padlock shows the connection is encrypted.',
    compare: 'Unlike HTTP, data cannot easily be read if intercepted.',
    level: 'core',
    simulated: true,
  },
  {
    acronym: 'DNS',
    name: 'Domain Name System',
    purpose:
      'Resolves domain names such as www.school.example to IP addresses.',
    layer: 'Application',
    port: 'UDP 53',
    example:
      'Before loading a website, the computer asks its DNS server for the site’s IP address.',
    level: 'core',
    simulated: true,
  },
  {
    acronym: 'SMTP',
    name: 'Simple Mail Transfer Protocol',
    purpose: 'Sends email and transfers it between mail servers.',
    layer: 'Application',
    port: 'TCP 25 / 587',
    example: 'Pressing Send passes your email to the outgoing mail server.',
    compare: 'SMTP sends; IMAP and POP3 retrieve.',
    level: 'core',
    simulated: false,
  },
  {
    acronym: 'IMAP',
    name: 'Internet Message Access Protocol',
    purpose:
      'Accesses and synchronises email that stays stored on the mail server.',
    layer: 'Application',
    port: 'TCP 143 / 993',
    example: 'Reading the same inbox on a phone and a laptop.',
    compare: 'POP3 usually downloads and removes messages from the server.',
    level: 'core',
    simulated: false,
  },
  {
    acronym: 'POP3',
    name: 'Post Office Protocol version 3',
    purpose: 'Retrieves email from a server to one device.',
    layer: 'Application',
    port: 'TCP 110 / 995',
    example: 'An email program downloads new messages to one computer.',
    compare: 'IMAP keeps messages on the server and in sync.',
    level: 'core',
    simulated: false,
  },
  {
    acronym: 'FTP',
    name: 'File Transfer Protocol',
    purpose: 'Transfers files between a client and a server.',
    layer: 'Application',
    port: 'TCP 20 / 21',
    example: 'Uploading website files to a web server.',
    compare: 'Standard FTP is not encrypted.',
    level: 'core',
    simulated: false,
  },
  {
    acronym: 'DHCP',
    name: 'Dynamic Host Configuration Protocol',
    purpose:
      'Automatically gives devices an IP address, subnet mask, gateway and DNS server.',
    layer: 'Application',
    port: 'UDP 67 / 68',
    example: 'A phone joining school Wi-Fi gets an address automatically.',
    level: 'enrichment',
    simulated: false,
  },
  {
    acronym: 'File sharing',
    name: 'File sharing (simplified SMB)',
    purpose:
      'Lets one computer open folders that another computer has chosen to share over the network.',
    layer: 'Application',
    port: 'TCP 445',
    example:
      'Pupil-PC-1 opens \\\\Pupil-PC-2\\Homework and copies notes.txt. In a peer-to-peer network every computer can do this.',
    compare:
      'FTP also moves files, but a client logs in to a dedicated FTP server.',
    level: 'core',
    simulated: true,
  },
  {
    acronym: 'TCP',
    name: 'Transmission Control Protocol',
    purpose:
      'Reliable, ordered delivery of a stream of data using acknowledgements and retransmission.',
    layer: 'Transport',
    example:
      'Web pages and email use TCP so nothing is missing or out of order.',
    compare: 'UDP is faster but gives no delivery guarantee.',
    level: 'core',
    simulated: true,
  },
  {
    acronym: 'UDP',
    name: 'User Datagram Protocol',
    purpose: 'Connectionless transport with no delivery guarantees.',
    layer: 'Transport',
    example: 'DNS queries and live video use UDP.',
    compare: 'TCP adds reliability at the cost of extra messages.',
    level: 'core',
    simulated: true,
  },
  {
    acronym: 'IP',
    name: 'Internet Protocol',
    purpose:
      'Gives devices logical addresses and carries packets across networks via routers.',
    layer: 'Internet',
    example:
      'A packet from 192.168.1.10 to 192.168.2.30 keeps both addresses across every router.',
    level: 'core',
    simulated: true,
  },
  {
    acronym: 'ICMP',
    name: 'Internet Control Message Protocol',
    purpose: 'Network control and diagnostic messages.',
    layer: 'Internet',
    example: 'ping sends ICMP echo requests and waits for echo replies.',
    level: 'enrichment',
    simulated: true,
  },
  {
    acronym: 'ARP',
    name: 'Address Resolution Protocol',
    purpose:
      'Finds the MAC address that belongs to an IPv4 address on the local network.',
    layer: 'Link',
    example:
      '“Who has 192.168.1.1?” is broadcast; the router replies with its MAC address.',
    level: 'enrichment',
    simulated: true,
  },
  {
    acronym: 'Ethernet',
    name: 'Ethernet',
    purpose:
      'Carries frames between devices on a wired local network using MAC addresses.',
    layer: 'Link',
    example:
      'A switch forwards a frame only to the port where the destination MAC was learned.',
    level: 'core',
    simulated: true,
  },
  {
    acronym: 'Wi-Fi',
    name: 'Wireless LAN (IEEE 802.11)',
    purpose:
      'Carries frames over radio between wireless devices and an access point.',
    layer: 'Link',
    example: 'A laptop joins the SSID LondonOffice with a password.',
    level: 'core',
    simulated: true,
  },
];

export const layerInfo = {
  Application:
    'Data the user’s program works with, e.g. a web request or email.',
  Transport:
    'Splits data into segments, adds port numbers and (for TCP) makes delivery reliable.',
  Internet:
    'Adds source and destination IP addresses so packets can be routed between networks.',
  Link: 'Adds MAC addresses and moves the frame across one physical or wireless link.',
} as const;

export const simplifications = [
  'Switches never loop frames: each frame visits a switch once. Real networks use Spanning Tree Protocol (STP) to prevent loops.',
  'ARP caches clear whenever you change the network, so you always see ARP happen.',
  'Service traces simplify TCP to a handshake and an exchange. The packet lab uses a 16-byte message, cumulative ACKs and a deterministic loss of part two. It omits timers, windows and congestion control.',
  'HTTPS encryption is simulated: the page is marked secure but no real cryptography happens.',
  'Wireless security (WPA2/WPA3) is a password check only.',
  'No real network traffic, DNS lookups or web requests ever leave your browser.',
];
