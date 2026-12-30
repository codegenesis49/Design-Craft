// The classroom simulations, and the place in the curriculum where each one
// belongs. They are whole pages in public/simulators and public/cybercraft.
// Those Akpan taught with (cpu, computer, ram, tcpip, dos, malware) are kept as
// they were. To add one: put the page there, then name it here.
// A lab of the site can be named too: its address starts with "#/".
export type Simulation = { id: string; title: string; about: string; url: string; minutes: number; /** Its layout needs a wide screen. */ laptop?: boolean };
/** The sections are the steps it belongs to. Lessons are edited on the site, so a step can go; the simulation then moves to the lesson's last step. */
type Place = { unit: string; code: string; sections?: string[] };

export const SIMULATIONS: (Simulation & { at: Place[] })[] = [
  { id: 'cpu', title: 'Fetch, decode, execute: Inside the CPU', url: 'simulators/cpu.html', minutes: 10,
    about: 'Load a small program. Watch addresses, instructions and data move between the CPU and RAM.',
    at: [{ unit: 'j277-p1', code: '1.1.1', sections: ['the-fetch-decode-execute-cycle'] }] },
  { id: 'cpu-performance', title: 'CPU performance: Inside the CPU', url: 'simulators/cpu.html', minutes: 10,
    about: 'Choose Explore, then Perf. Lab. Change the clock speed, cache size and number of cores, and compare the results.',
    at: [{ unit: 'j277-p1', code: '1.1.2', sections: ['why-doubling-the-cores-may-not-halve-the-time'] }] },
  { id: 'computer', title: 'Inside the Computer', url: 'simulators/computer.html', minutes: 15,
    about: 'Start a computer and follow data between storage, RAM and the CPU. It also has a CPU register lab.',
    at: [{ unit: 'j277-p1', code: '1.1.1', sections: ['what-do-the-registers-hold'] }, { unit: 'j277-p1', code: '1.2.1', sections: ['from-switching-on-to-saving'] }] },
  { id: 'ram', title: 'RAM memory simulator', url: 'simulators/ram.html', minutes: 10,
    about: 'Open and close programs. See RAM fill up, and what virtual memory does when it is full.',
    at: [{ unit: 'j277-p1', code: '1.2.1', sections: ['why-can-switching-between-apps-feel-slow'] }, { unit: 'j277-p1', code: '1.5.1', sections: ['when-ram-is-full'] }] },
  { id: 'tcpip', title: 'TCP/IP model simulator', url: 'simulators/tcpip.html', minutes: 10,
    about: 'Follow a web page request down the four layers, across the network and up again.',
    at: [{ unit: 'j277-p1', code: '1.3.2', sections: ['follow-an-email-through-tcp-ip'] }] },
  { id: 'dos', title: 'DoS and DDoS attack simulator', url: 'cybercraft/dos.html', minutes: 10,
    about: 'Flood a web server with requests. See who can still use it, and when a firewall helps.',
    at: [{ unit: 'j277-p1', code: '1.4.1', sections: ['why-might-a-website-stop-responding'] }, { unit: 'j836-r050', code: '4.1', sections: ['denial-of-service'] }, { unit: 'j836-r050', code: '4.2', sections: ['denial-of-service'] }] },
  { id: 'malware', title: 'Malware simulator', url: 'cybercraft/malware.html', minutes: 15,
    about: 'Compare how a virus, a worm, a Trojan and ransomware get in and spread.',
    at: [{ unit: 'j277-p1', code: '1.4.1', sections: ['types-of-malware'] }, { unit: 'j836-r050', code: '4.1', sections: ['malware'] }] },
  { id: 'virus', title: 'Virus mission', url: 'cybercraft/virus.html', minutes: 15, laptop: true,
    about: 'Investigate a file that infects a school computer.',
    at: [{ unit: 'j277-p1', code: '1.4.1', sections: ['types-of-malware'] }, { unit: 'j836-r050', code: '4.1', sections: ['malware'] }] },
  { id: 'worm', title: 'Worm mission', url: 'cybercraft/worm.html', minutes: 15, laptop: true,
    about: 'Stop malware that spreads across a network by itself.',
    at: [{ unit: 'j277-p1', code: '1.4.1', sections: ['types-of-malware'] }, { unit: 'j836-r050', code: '4.1', sections: ['malware'] }] },
  { id: 'ransomware', title: 'Ransomware mission', url: 'cybercraft/ransomware.html', minutes: 15, laptop: true,
    about: 'Find out how files were locked, and how to get them back.',
    at: [{ unit: 'j277-p1', code: '1.4.1', sections: ['types-of-malware'] }, { unit: 'j836-r050', code: '4.1', sections: ['malware'] }] },
  { id: 'spyware', title: 'Spyware mission', url: 'cybercraft/spyware.html', minutes: 15, laptop: true,
    about: 'Track down software that secretly records what a user types.',
    at: [{ unit: 'j277-p1', code: '1.4.1', sections: ['types-of-malware'] }, { unit: 'j836-r050', code: '4.1', sections: ['malware'] }] },
  { id: 'firewall', title: 'Network filtering: firewall mission', url: 'cybercraft/firewall.html', minutes: 15, laptop: true,
    about: 'Write rules that allow or block network traffic. Then test them against live requests.',
    at: [{ unit: 'j277-p1', code: '1.4.2', sections: ['why-use-more-than-one-control'] }, { unit: 'j836-r050', code: '4.3', sections: ['physical', 'logical'] }] },
  { id: 'images-sound', title: 'Images and sound in binary', url: 'simulators/images-sound.html', minutes: 15,
    about: 'Change the resolution, colour depth and sample rate. See and hear the quality change, with the file size.',
    at: [{ unit: 'j277-p1', code: '1.2.4', sections: ['how-does-sampling-affect-playback'] }] },
  { id: 'translators', title: 'Compiler and interpreter, side by side', url: 'simulators/translators.html', minutes: 10,
    about: 'Watch both translate the same program. Run it twice, then put mistakes in it.',
    at: [{ unit: 'j277-p2', code: '2.5.1', sections: ['compiler-or-interpreter'] }] },
  { id: 'connectivity', title: 'Which connection still works?', url: 'simulators/connectivity.html', minutes: 10,
    about: 'Walk away with a laptop. See when Wi-Fi, Bluetooth, a cable, a hotspot and 4G or 5G stop working.',
    at: [{ unit: 'j836-r050', code: '5.4.2', sections: ['methods'] }] },

  { id: 'embedded', title: 'Embedded systems lab', url: '#/systemscraft/embedded', minutes: 10,
    about: 'See how a small computer inside a device reads sensors and controls it.',
    at: [{ unit: 'j277-p1', code: '1.1.3', sections: ['how-does-the-heater-know-when-to-stop'] }] },
  { id: 'storage', title: 'Storage lab', url: '#/systemscraft/storage', minutes: 10,
    about: 'Compare optical, magnetic and solid state storage with copy tests and knock tests.',
    at: [{ unit: 'j277-p1', code: '1.2.2', sections: ['how-to-compare-two-storage-devices'] }] },
  { id: 'networkcraft', title: 'Build a network', url: '#/networkcraft', minutes: 20,
    about: 'Connect computers, switches and routers. Then send data and watch where it goes.',
    at: [{ unit: 'j277-p1', code: '1.3.1', sections: ['connecting-the-room'] }] },
  { id: 'os', title: 'Operating system lab', url: '#/systemscraft/os', minutes: 10,
    about: 'Use a simulated desktop and see what the operating system does behind it.',
    at: [{ unit: 'j277-p1', code: '1.5.1', sections: ['between-you-and-the-hardware'] }] },
  { id: 'utility', title: 'Utility software lab', url: '#/systemscraft/utility', minutes: 10,
    about: 'Try defragmentation, compression and encryption, and see the data change.',
    at: [{ unit: 'j277-p1', code: '1.5.2', sections: ['why-does-one-file-take-several-journeys-to-read'] }, { unit: 'j277-p1', code: '1.2.5', sections: ['how-can-a-file-shrink-without-losing-anything'] }] },
  { id: 'algorithms', title: 'Searching and sorting, step by step', url: '#/codecraft/algorithms', minutes: 15,
    about: 'Watch linear and binary search, and bubble, insertion and merge sort, one step at a time.',
    at: [{ unit: 'j277-p2', code: '2.1.3', sections: ['merge-sort'] }] },
  { id: 'sql', title: 'SQL practice', url: '#/sqlcraft', minutes: 15,
    about: 'Write SELECT, FROM and WHERE, and see the records that match.',
    at: [{ unit: 'j277-p2', code: '2.2.3', sections: ['select-fields-and-filter-records'] }] },
  { id: 'logic', title: 'Truth table lab', url: '#/systemscraft/logic/truth-tables', minutes: 10,
    about: 'Switch the inputs of AND, OR and NOT gates on and off, and see the output.',
    at: [{ unit: 'j277-p2', code: '2.4.1', sections: ['truth-tables'] }] },
  { id: 'forms', title: 'Build and test a form', url: '#/formcraft', minutes: 20,
    about: 'Add validation to a form. Then type valid and invalid data to test it.',
    at: [{ unit: 'j836-r050', code: '3.2.3', sections: ['how'] }] },
  { id: 'iot', title: 'Smart home', url: '#/emerging/iot', minutes: 15,
    about: 'Connect sensors and devices in a house, and see them react to each other.',
    at: [{ unit: 'j836-r050', code: '6.1', sections: ['d2d', 'h2d'] }] },
];

/** The simulations for a topic, or for one section of its lesson. Keys are all the sections the lesson has now. */
export function simulationsFor(unit: string, code: string, section?: string, keys: string[] = []): Simulation[] {
  return SIMULATIONS.filter((s) => s.at.some((p) => p.unit === unit && p.code === code
    && (section === undefined || (p.sections?.some((x) => keys.includes(x)) ? p.sections.includes(section) : section === keys[keys.length - 1]))));
}
