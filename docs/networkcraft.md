# NetworkCraft and CyberCraft: audit and backlog

## Codebase audit (December 2026, main at d82de76)

| Area | What exists | Reused for NetworkCraft |
| --- | --- | --- |
| Frontend | React 18 + Vite + TypeScript, HashRouter, lucide-react, `@xyflow/react` (React Flow 12) already used by DesignCraft | React Flow for the canvas, lucide icons, no new dependencies |
| Routing | `src/App.tsx` switches on path; labs are lazy-loaded (`/sqlcraft`) | `/networkcraft` added the same way |
| Catalog | `src/platform/Catalog.tsx` lists labs; NetworkCraft was "Coming soon" | Now links to `/networkcraft` (env override still works) |
| Auth / storage | Supabase auth; `useWorkspace()` gives per-user prefixed localStorage | Autosave, saved projects and challenge progress use `useWorkspace().storage` |
| Theme | `itcraft.theme` preference shared across the platform | Same preference, so dark/light follows the user |
| Undo | `src/hooks/useHistory.ts` | Same hook |
| Cloud projects | Phase 3 PRs #5–#8 (open) add `projects` / `project_artifacts` | Not touched. Once merged, NetworkCraft saves become a `networkcraft` artifact kind |
| CyberCraft | Not in the repo before this change. Six standalone HTML missions supplied by Akpan | Copied to `public/cybercraft/`; the analyst-workstation desktop is rebuilt as the shared React `VirtualDevice` |
| Gamification / challenge engine | No shared engine yet (SQLCraft has its own activity store) | XP shown, progress stored locally. Moves to the shared engine when it exists, to avoid a second engine |

Known gaps noticed: no shared challenge/assessment/gamification service yet; deep links rely on HashRouter (fine on Netlify); CyberCraft missions are vanilla HTML and use brand names in their fictional desktops.

## What phase 1 delivers

- `src/networkcraft/engine/`: a pure TypeScript simulator, separate from the renderer.
  - IPv4 validation, subnet maths, longest-prefix static routing, default routes.
  - Switches learn MAC addresses from traffic, flood unknown and broadcast frames, forward known unicast, honour disabled ports, and the MAC table can be cleared.
  - ARP with duplicate-IP warnings; routers rewrite MAC addresses per hop while IPs stay the same; TTL stops routing loops.
  - Wireless access points with SSID, simulated WPA2/WPA3 password check, radio on/off, management IP.
  - DNS service with editable records; HTTP/HTTPS web service with editable pages; TCP handshake shown.
  - Distinct failures: no IP, invalid config, cable/Wi-Fi not connected, gateway unreachable, no route, reply lost (missing return route), TTL expired, DNS not configured / unreachable / disabled / name not found, service disabled, 404.
  - Every step is a structured `SimEvent` (timestamp, device, link, protocol, status, message, four TCP/IP layers).
- Workspace: device library (drag or click), React Flow canvas (zoom, pan, snap, LAN/WAN labels, cables, delete, duplicate, undo/redo, reset), device inspector, resizable/collapsible simulation console with play/pause/step/back/speed, protocol and device filters, and a four-layer packet inspector.
- Shared virtual device (`src/shared/virtual-device/`) with Network Settings, Wi-Fi, Web Browser, Command Prompt (`ipconfig`, `ping`, `nslookup`, `tracert`, `arp -a`), Server Services and Device Info.
- Challenge: London and Manchester offices, with clear steps, self-tests, functional checks that accept other valid designs, hints and an exit quiz.
- Fix the Network: three incidents (missing return route, missing DNS record, wrong gateway) with progressive hints, hidden-cause feedback and a quiz.
- Protocol Library with GCSE core vs enrichment, ports as information only, and a list of simplifications.

Tests: `src/tests/networkcraft-engine.test.ts` (engine) and `scripts/review/networkcraft.cjs` (builds the whole challenge through the UI in Chrome).

## What iteration 2 delivers

- **CyberCraft look**: CyberCraft palette (#090d13 background, cyan/green/amber/red status), Rajdhani headings and Share Tech Mono labels (bundled via @fontsource), dark by default (`networkcraft.theme`), light theme kept.
- **Hardware assets**: `src/shared/assets/hardware.tsx`, 19 original SVG illustrations (desktop, laptop, phone, printer, router with antennas, 1U switch, hub, access point, firewall, generic/DNS/web/email/file/DHCP servers, internet, WAN, Ethernet, wireless). Original artwork, so no licence or attribution is needed; stored in the repo. Server pictures follow the services a server runs.
- **Device size**: S/M/L control in the top bar (44/58/76 px boxes, saved per user). Nodes are compact tiles with mono name, IP and a text status line (never colour alone).
- **Asset library**: 3-column grid with names under icons, search, tooltips, drag or click to add, grouped as End Devices, Network Devices, Servers, Connections, Wireless, WAN Infrastructure. Ethernet and WAN link tools connect two clicked devices. Only simulated items are listed (no firewall/cloud placeholders).
- **Advanced options** (top bar, `networkcraft.advanced`): core mode hides subnet masks (auto 255.255.255.0), route masks, prefix lengths, ports, sequence numbers and TTL. Advanced shows them.
- **Engine**: hubs (flood, never learn), phones, printers, several Wi-Fi clients per access point, peer-to-peer file sharing (TCP 445, shared folders, synthetic files), local hostname discovery for ping and file sharing, `Exchange` records of who requested what from whom.
- **Network analysis** (`engine/analysis.ts`): architecture (client-server, peer-to-peer, hybrid, or not enough information; a server icon alone never counts) separately from topology (star, extended star, full/partial mesh, chain), LAN/WAN scope, wired/wireless/mixed, services, protocols, configuration problems and real reachability between LANs. Configuration and observed-traffic modes.
- **Network Intelligence panel**: side tab next to the Inspector, collapsible. In any activity pupils classify the network first, then reveal and compare.
- **Templates** (`engine/templates.ts`): 11 working networks (basic LAN, wireless LAN, client-server, peer-to-peer, star, mesh, hybrid, two LANs over a WAN, three sites, DNS and web, faulty lab) with preview, objectives, protocols, difficulty, time, and Explore / Build / Troubleshoot. Every template passes its own checks, every fault breaks one, Build starts unsolved, and each start is a fresh copy. Five more (email, FTP, TCP/IP lab, packet switching, secure network) are listed as not available yet.
- **Learn**: star, mesh, LAN/WAN, wired/wireless and client-server vs P2P lessons with advantages, disadvantages, a check question and links to templates.
- **Virtual desktop**: File Manager (documents, shared folders, browse \\name or IP, copy over the network), device Packet Inspector, smartphone form factor. The "Soon" email and FTP icons were removed.
- **Explanations**: About-this-device card, cable/WAN explanation toast when connecting, plain-English protocol note in the packet inspectors.
- **Animation and controls**: labelled packet pills (envelope + protocol, e.g. ICMP echo, TCP SYN, DNS) travelling on the real link, switch port callouts, router decision callouts, failure marker at the device or link, Real time vs Simulation (step) mode, Reduce motion.

Tests: `src/tests/networkcraft-analysis.test.ts` (templates, faults, analysis, file sharing, hubs, hostname ping) and the extended `scripts/review/networkcraft.cjs`.

## Backlog (in order)

1. **Email**: SMTP/IMAP/POP3 services, accounts, email client app, IMAP vs POP3 comparison, email faults. Completes London/Manchester steps 8–10.
2. **FTP**: FTP service and client app, permissions (peer-to-peer file sharing is done).
3. **DHCP**: pools, exclusions, leases, Discover/Offer/Request/Acknowledge, static vs automatic.
4. **Packet switching and encapsulation lab**: segmentation, numbered segments, loss, retransmission, reassembly, TCP vs UDP.
5. **Redundancy**: automatic failover over alternative paths (the three-site template uses static routes, so a cut link is not rerouted yet).
7. **CyberCraft on NetworkCraft**: firewall device and rules, incidents on pupil-built networks, port the five missions onto `VirtualDevice`.
8. **Shared services**: cloud save via Phase 3 project storage; XP, streaks and progress through a shared challenge/gamification engine; teacher assignment and analytics; teacher demonstration mode.
9. Firewall device, internet/WAN cloud devices, tablet; drawn assets exist, simulation does not.
