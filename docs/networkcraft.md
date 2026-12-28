# NetworkCraft and CyberCraft: audit and backlog

## Codebase audit (December 2026, main at d82de76)

| Area                            | What exists                                                                                                         | Reused for NetworkCraft                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Frontend                        | React 18 + Vite + TypeScript, HashRouter, lucide-react, `@xyflow/react` (React Flow 12) already used by DesignCraft | React Flow for the canvas, lucide icons, no new dependencies                                                   |
| Routing                         | `src/App.tsx` switches on path; labs are lazy-loaded (`/sqlcraft`)                                                  | `/networkcraft` added the same way                                                                             |
| Catalog                         | `src/platform/Catalog.tsx` lists labs; NetworkCraft was "Coming soon"                                               | Now links to `/networkcraft` (env override still works)                                                        |
| Auth / storage                  | Supabase auth; `useWorkspace()` gives per-user prefixed localStorage                                                | Autosave, saved projects and challenge progress use `useWorkspace().storage`                                   |
| Theme                           | `itcraft.theme` preference shared across the platform                                                               | Same preference, so dark/light follows the user                                                                |
| Undo                            | `src/hooks/useHistory.ts`                                                                                           | Same hook                                                                                                      |
| Cloud projects                  | Phase 3 PRs #5–#8 (open) add `projects` / `project_artifacts`                                                       | Not touched. Once merged, NetworkCraft saves become a `networkcraft` artifact kind                             |
| CyberCraft                      | Not in the repo before this change. Six standalone HTML missions supplied by Akpan                                  | Copied to `public/cybercraft/`; the analyst-workstation desktop is rebuilt as the shared React `VirtualDevice` |
| Gamification / challenge engine | No shared engine yet (SQLCraft has its own activity store)                                                          | XP shown, progress stored locally. Moves to the shared engine when it exists, to avoid a second engine         |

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

- **CyberCraft look**: CyberCraft palette (#090d13 background, cyan/green/amber/red status), Rajdhani headings and Share Tech Mono labels (bundled via @fontsource), used by the dark theme. NetworkCraft opens in the site's soft page colour (`networkcraft.theme.v2`), with the dark look one click away.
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

## Progressive challenges, phase 1 (challenges 1–3 journey)

- **40 challenges in four pathways** (`engine/pathways.ts`): At this stage Network Technician 1–10 were playable; Administrator 11–20, Engineer 21–30 and Specialist 31–40 are listed with their development phase and have no buttons. Pathways are learning levels, not certifications.
- **Requirements library** (`engine/requirements.ts`): reusable checks that test the pupil's real network (device counts, cabled to a switch, valid/unique addresses, same subnet, every pair pings, WAP on the wired LAN, WAP secured, joined Wi-Fi, file transferred with provenance, star topology, switch learned N MACs). Any working design passes; each failed check gives evidence and "Investigate" text.
- **Challenge panel** (`Pathways.tsx`): always open above the canvas, scrolls on its own and can be resized. Title, number, pathway, XP, scenario, objectives, client requirements, optional step-by-step guide, success criteria with ✔/✖ and evidence, Test Network, Submit Challenge (only when every criterion passes), hints, exit quiz, Next challenge.
- **Progressive state**: each challenge starts from a copy of the pupil's submitted network for the one before; submissions are never overwritten. Without a submission it starts from a ready-made network. Drafts autosave so pupils can resume (`networkcraft.pathways.v1`).
- **Teacher links**: `#/networkcraft/challenge/<id>` opens a challenge directly (Copy pupil link in the panel and on cards).
- **Gallery**: compact cards with preview, number, difficulty, XP, protocols, completion, best attempt and quiz score, Resume / Start Challenge / Link. XP, challenges done and a day streak are computed locally (no shared XP engine yet).
- **File system and transfers**: Desktop, Documents, Downloads and Received Files folders per device (`engine/types.ts`), File Manager with folder sidebar, open, rename, copy, delete, create, share (read only or read & write). **File Transfer** app with local and remote panes, upload, download, progress bar and log. `engine/files.ts` writes the file only after the simulator reports success; failures write nothing. Underneath it uses simplified SMB; FTP arrives in the Administrator pathway.
- **Switch window**: double-click a switch, hub or access point for Overview, Ports, MAC Address Table (with Clear), Activity Log and Statistics built from the simulator's events; step teaching mode toggle. Device Info shows the computer's ARP cache, kept separate from the switch's MAC table and DNS.
- **Canvas**: switch learning, forwarding and flooding get callouts; wireless relay between two clients of the same access point now works; added devices no longer stack on top of each other; library desktops are named Desktop-1, Desktop-2.

Tests: `src/tests/networkcraft-pathways.test.ts` (catalogue, solutions pass, starters fail, progressive copies, alternative designs, wrong Wi-Fi password, transfers, permissions, MAC learning, switch log) and `scripts/review/networkcraft-journey.cjs` (challenges 1 → 2 → 3 through the UI only).

Limits at the end of phase 1: challenges 11–40 are not playable yet; packet segmentation, loss and retransmission, DHCP, email, FTP and teacher demonstration mode are later phases; progress is stored per browser/user workspace, not in the cloud; the ARP cache empties whenever the network is edited.

## Progressive challenges, phase 3 (Network Administrator 11–20)

- **Ten playable Administrator challenges** (`engine/pathways.ts`), each extending the previous submission: peer-to-peer file sharing, centralised file storage, client-server network, comparing the two (hybrid), web server, DNS name resolution, SMTP, IMAP, POP3 vs IMAP, FTP. Engineer 21–30 and Specialist 31–40 are listed as planned.
- **Email in the engine** (`Simulator.sendMail`, `fetchMail`): SMTP on TCP 25 (account login, local delivery, bounce for unknown mailboxes, relay to another domain's mail server found with DNS), IMAP on 143 (mail stays on the server), POP3 on 110 (mail downloaded and removed). `engine/mail.ts` writes messages only after success.
- **FTP in the engine** (`ftpList`, `ftpGet`, `ftpPut`, TCP 21): login checked, upload permission, `530 Login incorrect`, and the user name and password visible in the Packet Inspector to show FTP is unencrypted. `ftpDownload`/`ftpUpload` in `engine/files.ts` record provenance (`via: 'FTP'`).
- **New library servers**: Email server (domain, SMTP/IMAP/POP3 toggles, mailboxes) and FTP server (users, allow uploads). Every server's Services panel can turn on email and FTP.
- **Email Client app** on desktops, laptops and phones: Inbox (Check mail), New email (Send with SMTP), Sent, Account settings (address, password, mail server, IMAP or POP3).
- **File Transfer** now has a Protocol choice: File sharing (SMB, simplified) or FTP with user name and password.
- Switches now have 16 ports so the office can hold its servers.
- **Requirements added** (`engine/requirements.ts`): peerToPeerSharing, centralStorage, clientsDownloaded, hybridUse, webReachable (by IP or by DNS name), mailServer, mailDelivered, imapRead, pop3Read, mailboxesWork, ftpServer, ftpTransfers.

Tests: `src/tests/networkcraft-services.test.ts` (SMTP delivery, bounce, wrong password, SMTP off, IMAP vs POP3, relay across domains via DNS, FTP download/upload, wrong password, uploads off) and `scripts/review/networkcraft-admin.cjs` (challenges 17–20 through the UI).

## Phase 4 · Network Engineer (21–30)

Open Challenges → Network Engineer or launch `#/networkcraft/challenge/engineer-21`. Atlas Studio starts a new two-office commission with a supplied address plan. Cable the offices, configure the gateways, move East onto a WAN, then send a message and download the plan. The guided fields write the same gateways and static routes as the Inspector. Use Advanced options to inspect subnet masks. In challenge 30 the direct link is down. Configure the outbound and return paths through the relay. Failover is manual.

The packet lab uses a 16-byte ASCII message. Choose Protocol → Message and select a frame to see all four layers. The lab sends the segments and acknowledgements through the configured links. Loss exercises omit the second chunk once. TCP buffers later bytes, acknowledges the first gap and retries once. UDP leaves recovery to the application. The demonstration omits handshake timing, congestion control and window negotiation. The simulated TLS label conceals application data in the packet inspector without performing real encryption.

## Phase 5 · Network Specialist (31–40)

Start at `#/networkcraft/challenge/specialist-31`. Repair DNS, outgoing and incoming email, routing and wireless access. Compare web traffic, investigate the Atlas policy and configure the West router. Challenge 39 requires evidence of the original denial and successful retests. The final exercise adds a workstation and restores business services to the existing network.

The simulated policy matches destination ports on forwarded packets. A stopped service cannot earn credit for a firewall denial. **Test these rules in CyberCraft** opens Operation Gatekeeper in a separate tab with a practice copy of six service decisions. Only port numbers travel in the URL fragment. No accounts, messages or files are transferred. Changes in the practice copy stay there.

## Teaching and assessment

- Run a test and open Simulation console → Teacher demo. Replay, pause, filter by protocol or device, and step in either direction. Exit demo to resume editing.
- Use Teaching → Hide Network Intelligence in the device library, or Copy assessment link in the challenge panel. The link adds `?assessment=1` inside the hash route. This hides the panel and disables its toggle for that link. It is a presentation aid and does not enforce exam security.
- Challenges 22–40 copy compatible submissions. Direct starts and incompatible layouts use a ready-made starter. The original submission remains available. Three quiz questions per new challenge score separately from practical checks. Progress remains in the current browser workspace.

## CyberCraft lesson simulators

`public/cybercraft/dos.html` (mission 007, DoS and DDoS) and `public/cybercraft/malware.html` (mission 008: `#virus`, `#worm`, `#trojan`, `#ransomware`) are the simulators Akpan taught with, kept as they were. Each is one self-contained file. The only changes are a link back to the missions, fonts loaded from this site, a label that was cut off on phones, and Reset now stops a half-finished animation.

Both are classroom models that send nothing over a network. `src/tests/cybercraft-simulators.test.ts` fails if network code is added. Browser check: `scripts/review/cybercraft-simulators.cjs`.

## Verification

Run `npm test` and `npm run build`. The pathway suite checks all 40 starters and solutions. The advanced tests cover continuity, return routes, frame changes, loss, masked payloads, policy enforcement and incident evidence. With Chromium and the review dependencies installed, serve the build at localhost port 4260 and run `node scripts/review/networkcraft-advanced.cjs` to exercise all twenty new challenges. Set URL to override the server and SHOTS to an existing directory for screenshots.

## Remaining scope

Automatic route failover, DHCP, a dedicated firewall device, full CyberCraft mission imports and central assessment enforcement remain separate work.

## Tidier workspace and canvas controls (28 December 2026)

- **Canvas toolbar** (`CanvasBar.tsx`), directly above the canvas: undo, redo, network label and the ways to start again. In an activity: **Reset activity** (back to how it started) and **New blank canvas** (leaves the activity). In free build: **Clear canvas**. None of them asks first; the message that appears has an Undo button. A pathway challenge keeps its own draft when pupils leave it for a blank canvas.
- **Activity brief** (`ChallengePanel.tsx`) works like the pathway challenges: a slim banner with the question and Check my network, and everything else in the Activity / Challenge tab on the right. The canvas keeps its room.
- **View menu** (`ViewMenu.tsx`): device size, advanced options, reduce motion, hide Network Intelligence.
- **Simulation console** starts closed. The closed bar still shows the last result and the playback buttons.
- Below 1000px the side panel moves under the canvas; below 700px the page is one scrolling column with the library as a strip.
- Browser check: `scripts/review/networkcraft-canvas.cjs`.
