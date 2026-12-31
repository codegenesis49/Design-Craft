// The J277 lessons (Paper 1 and Paper 2), December 2026 round. Each lesson is
// the version that was live (before.json), with definitions first, pictures, and
// repeated parts removed. K keeps a step and changes parts of it. S is new.
// A step keeps its ID, because simulations, bookmarks and links use it.
import type { Block } from '../../../src/lessons/TopicBody';
export type Kept = { keep: string; h?: string; text?: string; def?: string[]; pic?: string; first?: Block[]; last?: Block[]; drop?: ('table' | 'code' | 'blocks' | 'pictures' | 'paragraphs' | 'worked')[] };
export type New = { id: string; h: string; def?: string[]; text?: string; pic?: string; blocks?: Block[] };
export type Step = Kept | New;
const K = (keep: string, o: Omit<Kept, 'keep'> = {}): Kept => ({ keep, ...o });
const S = (id: string, h: string, o: Omit<New, 'id' | 'h'>): New => ({ id, h, ...o });
const P = (text: string): Block => ({ type: 'paragraph', text });
const T = (head: string, ...rows: string[]): Block => ({ type: 'table', head: head.split(' | '), rows: rows.map((r) => r.split(' | ')) });
const X = (wrong: string, text: string): Block => ({ type: 'misconception', wrong, text });
const W = (title: string, text: string): Block => ({ type: 'worked_example', title, text });
const R = (...points: string[]): Block => ({ type: 'summary', points });

export const LESSONS: Record<string, Step[]> = {
  '1.1.1': [
    K('keywords-1-1-1', { def: ['cpu', 'fetch-execute'], pic: 'fde-cycle', text: 'In the game, your score of 20 is **data**. Adding 5 when you collect a coin is an **instruction**. The instruction is written ADD 5. ADD is the job to do and 5 is the value to use.', drop: ['blocks'] }),
    K('where-does-the-cpu-find-instructions', { def: ['von-neumann', 'memory-address'], text: 'While the game runs, instructions such as ADD 5 are in RAM. The score of 20 is in the same RAM, at a different address.', drop: ['paragraphs'], last: [P('Wires called buses carry addresses, data and control signals between the CPU and RAM. You do not need the names of the buses for J277.')] }),
    K('inside-the-cpu', { def: ['control-unit', 'alu', 'cache', 'register'], pic: 'cpu-parts', text: '', drop: ['table'] }),
    K('what-do-the-registers-hold', { def: ['pc', 'mar', 'mdr', 'acc'], text: 'Follow the four registers while the CPU fetches ADD 5 from address 24.', drop: ['table'], last: [X('The PC and the ACC both show 25, so they hold the same thing.', 'The 25 in the PC is an **address**, where the next instruction is. The 25 in the ACC is **data**, the new score.')] }),
    K('the-fetch-decode-execute-cycle', { text: 'Now follow one whole cycle. The accumulator holds 20, and ADD 5 is at address 24.' }),
    K('when-does-the-score-in-ram-change', { text: 'After ADD 5, the accumulator holds 25, but the score in RAM is still 20. The next instruction, **STORE 80**, copies the new score to address 80.' }),
  ],
  '1.1.2': [
    K('keywords-1-1-2', { text: '**CPU performance** means how much work a CPU can do in a given time. Three things affect it: **clock speed**, **cache size** and the **number of cores**.', drop: ['blocks'], last: [P('To compare two computers fairly, time them on the same task with the same software and settings.')] }),
    K('what-affects-performance', { def: ['clock-speed'], text: '' }),
    K('what-does-3-ghz-tell-you', { def: ['cache-size'], text: 'Reading from cache takes less time than reading from RAM. A larger cache means fewer trips to RAM.' }),
    K('why-doubling-the-cores-may-not-halve-the-time', { def: ['core'], text: 'Several cores can work at the same time, but only if the software can share out the work.', last: [X('A CPU with twice as many cores is always twice as fast.', 'Some tasks cannot be split. Software must also be written to use several cores.')] }),
    K('which-processor-would-you-choose'),
  ],
  '1.1.3': [
    K('keywords-1-1-3', { h: 'What is an embedded system?', def: ['embedded', 'sensor', 'actuator'], text: 'In the washing machine, a **sensor** measures the water level. The embedded system compares it with the level you chose. When there is enough water, it tells a valve to close. The valve is an **actuator**.', drop: ['blocks'] }),
    K('a-computer-with-a-specific-job', { h: 'Features of embedded systems', text: 'An embedded system does one job. A laptop is a **general-purpose** computer, because it can run many different programs.', last: [T('Feature | Why it helps', 'Does one specific task | The hardware and software can be made for that task.', 'Small and light | It fits inside another device.', 'Low power | It is cheap to run and can use a battery.', 'Little memory and a slower processor | It costs less to make.', 'Program often stored in ROM | It starts at once, and users cannot change it by accident.', 'Reliable | It can run for years without a restart.')] }),
    K('how-does-the-heater-know-when-to-stop', { text: 'You choose a 40°C wash. The embedded system compares each sensor reading with 40°C and controls the heater.' }),
    K('why-build-a-computer-into-a-product', { pic: 'embedded-devices', text: '' }),
  ],
  '1.2.1': [
    K('keywords-1-2-1', { def: ['primary-storage', 'volatile', 'non-volatile'], text: 'The CPU can only work with data that is in primary storage. Your unsaved work was in RAM, which is volatile. The saved copy was on a non-volatile drive, so it survived the power cut.', drop: ['blocks'] }),
    K('why-does-a-computer-need-ram-and-rom', { def: ['ram', 'rom'], pic: 'ram-rom', text: '', drop: ['table'] }),
    K('from-switching-on-to-saving', { text: 'Follow an essay from switching on to saving. Notice when there are two different copies of it.' }),
    K('why-have-cache-as-well-as-ram', { h: 'From registers to storage', pic: 'memory-pyramid', text: 'A computer uses several kinds of memory, because fast memory costs more. The data needed most often is kept closest to the CPU.' }),
    K('why-can-switching-between-apps-feel-slow', { def: ['virtual-memory'], text: 'Virtual memory lets you keep more programs open than RAM can hold.', last: [X('Virtual memory makes a computer faster.', 'It stops programs from closing when RAM is full, but it is slower than RAM. Adding more RAM is what makes the computer faster.')] }),
  ],
  '1.2.2': [
    K('keywords-1-2-2', { def: ['secondary-storage'], text: 'RAM loses its contents without power, so a computer needs somewhere else to keep programs and files. A storage **medium** holds the data, such as a DVD. A storage **device** reads and writes it, such as a DVD drive.', drop: ['paragraphs'] }),
    K('three-storage-technologies', { def: ['magnetic', 'optical', 'solid-state'], pic: 'storage-types', text: '', drop: ['table'], last: [T('Type | Good points | Weak points | Often used for', 'Magnetic | High capacity at a low cost | Moving parts can be damaged. Slower than solid state. | Backups and large amounts of data', 'Optical | Cheap, thin and light | Low capacity, slow and easy to scratch | Films, music and games on disc', 'Solid state | Very fast, quiet and hard to damage | Costs more for each gigabyte | Laptops, phones and cameras')] }),
    K('how-to-compare-two-storage-devices', { def: ['capacity', 'speed', 'portability', 'durability', 'reliability', 'cost'], text: 'Exam questions ask you to choose storage for a situation. Compare the devices using these six characteristics.', drop: ['table'] }),
    K('which-drive-suits-a-photographer', { h: 'Choosing storage', text: 'A photographer carries 600 GB of photographs between jobs. The prices are examples. The cheapest choice is not the best one here.', last: [P('For a backup that stays on a desk, a hard disk drive is a good choice. It gives more capacity for the money, and it will not be knocked about in a bag.'), R('Name a characteristic, such as durability.', 'Say what the device is like, for example "it has no moving parts".', 'Link it to the person: "so it will survive being carried in a bag".')] }),
  ],
  '1.2.3': [
    K('keywords-1-2-3', { h: 'Why computers use binary', def: ['binary', 'bit'], text: 'A computer is made of billions of tiny switches. Each switch is either on or off, so it can store a 1 or a 0. Everything a computer stores or processes must be turned into binary first.', drop: ['blocks'] }),
    K('bits-nibbles-and-bytes', { def: ['nibble', 'byte'], pic: 'bit-nibble-byte', text: 'A small b means bits and a capital B means bytes, so 8 Mb is the same as 1 MB.', drop: ['table'] }),
    K('from-bits-to-bytes', { pic: 'unit-steps', text: 'Larger files need larger units. For J277, each unit is 1,000 times bigger than the one before. OCR also accepts 1,024.' }),
    S('convert-units', 'Converting units', { blocks: [T('Conversion | Working | Result', '4.5 GB to MB | 4.5 × 1,000 | 4,500 MB', '4,500 MB to GB | 4,500 ÷ 1,000 | 4.5 GB', '3 bytes to bits | 3 × 8 | 24 bits', '24,000 bits to KB | 24,000 ÷ 8 = 3,000 bytes, then ÷ 1,000 | 3 KB'), R('To a smaller unit, multiply.', 'To a larger unit, divide.', 'Between bits and bytes, use 8.')] }),
    K('choose-the-right-formula', { text: 'Every file size works the same way. Count the things being stored, then multiply by the bits for each one. The answers below are in bits. Lesson 1.2.4 explains images and sound.' }),
    K('calculate-the-size-of-a-text-file', { text: 'Count every character. Spaces and punctuation are characters too.' }),
    K('compare-the-same-units', { h: 'Will the files fit?', text: 'Change both amounts into the same unit before you compare them. Here, 2 GB is 2,000 MB. The photos need 150 × 12 = 1,800 MB.', last: [P('There are **200 MB** left. 200 ÷ 12 = 16 with 8 MB left over, so 16 more photos fit. Always round down, because part of a photo is no use.')] }),
  ],
  '1.2.4': [
    K('keywords-1-2-4', { text: 'Numbers, text, images and sound are all stored in binary. The same bits can mean different things. For example, **01000001** can be the number 65 or the letter **A**.', drop: ['blocks'], last: [P('The file type tells the software how to read the bits.')] }),
    K('read-an-unsigned-binary-number', { def: ['denary'], pic: 'place-values', text: 'Write the place values from right to left, starting at 1 and doubling each time. Then add the place values that have a 1.', drop: ['table'] }),
    K('which-bit-makes-the-biggest-difference'),
    K('write-142-in-eight-bits'),
    K('four-bits-per-hex-digit', { def: ['hexadecimal'], pic: 'hex-split', text: 'Split the byte into two nibbles. Turn each nibble into one digit. The numbers 10 to 15 are written as A to F.', last: [T('Denary | 10 | 11 | 12 | 13 | 14 | 15', 'Hexadecimal | A | B | C | D | E | F'), P('To change 2D back into denary, multiply the first digit by 16. Then add the second digit: 2 × 16 + 13 = 45. People use hexadecimal because it is shorter than binary and easier to read.')] }),
    K('convert-189-to-hexadecimal', { text: 'Divide by 16. The whole number is the first digit and the remainder is the second.\n\n189 ÷ 16 = 11 remainder 13. In hexadecimal, 11 is B and 13 is D, so 189 is **BD**.' }),
    { keep: 'add-from-right-to-left', text: 'Add from right to left. When the answer has two digits, write the right one and carry the other.\n\n- 0 + 0 = 0\n- 0 + 1 = 1\n- 1 + 1 = 10, so write 0 and carry 1\n- 1 + 1 + 1 = 11, so write 1 and carry 1' },
    K('why-did-the-game-display-only-14-coins', { def: ['overflow'], pic: 'overflow', text: 'A game stores the number of coins in eight bits. A player has 200 coins and collects 70 more. The total, 270, needs nine bits.' }),
    K('moving-the-bits', { def: ['binary-shift'], text: 'Fill the empty places with zeros. Any bit that moves past the end is lost.', last: [T('Shift | Effect on the number', 'Left by 1 | × 2', 'Left by 2 | × 4', 'Left by 3 | × 8', 'Right by 1 | ÷ 2', 'Right by 2 | ÷ 4', 'Right by 3 | ÷ 8')] }),
    K('when-a-shift-loses-a-bit', { text: 'A shift can lose a bit at either end. The answer is then no longer exact.' }),
    K('how-text-becomes-binary', { def: ['character-set', 'ascii', 'unicode'], text: 'ASCII can store the name Ana but not the name 李. Unicode can store both. The price is that Unicode text can take up more space.', }),
    K('why-can-zebra-appear-before-apple', { h: 'Codes are in order', text: 'Letters have codes in alphabetical order, so the code for B is one more than the code for A. Capital letters and small letters have different codes. All the capitals come first, so a simple sort puts Zebra before apple.' }),
    K('how-a-bitmap-stores-a-picture', { def: ['bitmap', 'pixel'], text: 'Each pixel has a binary code for its colour. This image has four colours, so each pixel needs two bits.' }),
    K('resolution-or-colour-depth', { def: ['resolution', 'colour-depth'], pic: 'image-quality', text: '' }),
    K('calculate-a-bitmap-size', { def: ['metadata'], text: '**File size in bits = width × height × colour depth**\n\nA badge is 20 pixels wide and 10 pixels high, with a colour depth of 4 bits. 20 × 10 × 4 = 800 bits. Divide by 8 to get **100 bytes**. The real file is a little larger, because it also stores metadata.' }),
    S('how-sound-becomes-binary', 'Sound and sampling', { def: ['sampling', 'sample-rate', 'bit-depth'], text: 'Sound is a continuous wave, called **analogue**. A computer needs numbers, called **digital** data. The computer measures the height of the wave many times each second and stores each measurement in binary.', pic: 'sound-sampling' }),
    K('how-does-sampling-affect-playback', { h: 'Sound quality and file size', text: '' }),
  ],
  '1.2.5': [
    K('keywords-1-2-5', { h: 'Why files are compressed', def: ['compression'], text: 'A smaller file takes up less storage, uploads and downloads faster, and uses less mobile data. It may also fit under the size limit for an email.', drop: ['blocks'] }),
    K('choose-what-can-be-lost', { def: ['lossy', 'lossless'], pic: 'lossy-lossless', text: '' }),
    K('how-can-a-file-shrink-without-losing-anything', { text: 'Here is one way lossless compression can work. In this row of pixels, W is white and B is black. Instead of storing every pixel, store how many of the same colour come together. J277 does not ask you to use this method.' }),
    K('which-copy-should-the-media-club-keep', { text: 'Keep a lossless copy to edit. Send a smaller lossy copy to people with slow connections. Saving a lossy file as lossless later does not bring back the lost detail.' }),
  ],
  '1.3.1': [
    K('keywords-1-3-1', { def: ['network', 'lan', 'wan'], text: 'The computers in your school form a LAN. If the school is linked to another school in a different town, the two LANs are joined by a WAN.', drop: ['blocks'], last: [{ type: 'illustration', src: 'intro:1.3/where', alt: '' }] }),
    K('connecting-the-room', { def: ['nic', 'switch', 'wap', 'router', 'media'], pic: 'network-hardware', text: '', drop: ['table'] }),
    K('who-provides-the-files', { def: ['client', 'server', 'client-server', 'p2p'], pic: 'client-server-p2p', text: '', last: [T('Network | Advantages | Disadvantages', 'Client-server | Files, backups, updates and security are managed in one place. | A server costs money and needs a skilled person. If it fails, everyone is affected.', 'Peer-to-peer | Cheap and easy to set up. If one computer fails, the others still work. | Each computer must be backed up and kept secure on its own. It becomes slow with many computers.')] }),
    K('what-happens-when-a-link-breaks', { def: ['topology', 'star', 'mesh'], text: '' }),
    K('from-a-web-address-to-a-web-page', { h: 'The Internet, DNS and hosting', def: ['internet', 'dns', 'hosting', 'web-server'], pic: 'dns', text: '', drop: ['table'], last: [X('The Internet and the World Wide Web are the same thing.', 'The Internet is the network. The World Wide Web is the collection of web pages that you reach by using it.')] }),
    K('why-does-the-same-download-take-longer-in-class', { h: 'Bandwidth', def: ['bandwidth'], pic: 'bandwidth', text: 'A class downloads a 30 MB file on a 120 Mb/s connection. 30 MB is 30 × 8 = 240 megabits. The more people who download at once, the less bandwidth each one gets.' }),
    K('what-else-could-slow-things-down', { text: 'Five things affect how well a network performs.', last: [T('Factor | What it does', 'Bandwidth | More bandwidth lets more data through each second.', 'Number of users | More users share the same bandwidth.', 'Wired or wireless | A cable is usually faster and steadier than Wi-Fi.', 'Distance and walls | A Wi-Fi signal gets weaker.', 'Errors and interference | Data that is damaged must be sent again.')] }),
    K('should-the-school-use-cloud-storage', { def: ['cloud'], pic: 'cloud', text: '' }),
  ],
  '1.3.2': [
    K('keywords-1-3-2', { h: 'Protocols and standards', def: ['protocol', 'standard'], text: 'Two people need to speak the same language to understand each other. In the same way, two devices must follow the same protocol. Standards mean that a laptop from one company works with a switch from another.', drop: ['blocks'] }),
    K('choose-a-connection-for-a-school-production', { def: ['ethernet', 'wifi', 'bluetooth'], pic: 'wired-wireless', text: 'A school drama club is choosing connections for a show. The table shows what suits each job.' }),
    K('what-can-someone-read-on-a-shared-network', { h: 'Encryption', def: ['encryption', 'plaintext', 'ciphertext'], pic: 'encryption', text: 'Wireless signals travel through the air, so anyone nearby can pick them up. Encryption keeps the message private.', }),
    K('recognise-an-ip-or-mac-address', { def: ['ip-address', 'mac-address'], text: 'A device uses both kinds of address.' }),
    K('printing-in-school-or-sending-an-email', { text: 'A laptop is connected to the school Wi-Fi. See which address is used for each job.' }),
    K('protocols-you-need-to-recognise', { h: 'Protocols to learn', pic: 'email-protocols', text: 'Learn what each protocol is for.' }),
    K('follow-an-email-through-tcp-ip', { h: 'TCP/IP and layers', def: ['tcp', 'ip', 'layer'], pic: 'tcpip-layers', text: 'TCP and IP work together to send data across the Internet. For J277, you do not need the names of the four layers. You do need to know why layers are used.' }),
    K('why-use-layers', { text: '', last: [T('Benefit | Example', 'Each layer does one job, so it is simpler to design. | A team can work on email without thinking about cables.', 'One layer can change without changing the others. | You move from Wi-Fi to a cable and your email app still works.', 'Different companies can make parts that work together. | Any browser can use any brand of router.', 'Faults are easier to find. | Web pages load but email fails, so the cable is not the problem.')] }),
    K('what-is-inside-a-packet', { h: 'Going further: inside a packet', text: 'This part is not needed for J277. Each layer adds its own information, called a **header**, around the data.', drop: ['table'] }),
  ],
  '1.4.1': [
    K('keywords-1-4-1', { def: ['threat', 'vulnerability'], text: 'In the email story, the threat is the person who wants your password. The vulnerability is a user who trusts the message.', drop: ['blocks'] }),
    K('types-of-malware', { def: ['malware', 'virus', 'worm', 'trojan', 'spyware', 'ransomware'], pic: 'malware-types', text: '', drop: ['table'] }),
    K('phishing-and-social-engineering', { def: ['social-engineering', 'phishing'], text: '', last: [P('It can also happen by phone. A caller says they are from the IT team and asks for a sign-in code. The right answer is to end the call and contact the IT team yourself.')] }),
    K('threats-to-networks-and-data', { h: 'Brute-force attacks', def: ['brute-force'], pic: 'brute-force', text: 'The attacker wants to get into an account. A long password has far more combinations, so it takes far longer to find. Locking the account after a few wrong tries stops the attack.', drop: ['table'] }),
    K('why-might-a-website-stop-responding', { h: 'Denial of service attacks', def: ['dos', 'ddos'], pic: 'dos-ddos', text: 'A server can only answer a certain number of requests each second. The attacker may want to damage a business, or to demand money. No data has to be stolen.' }),
    S('data-interception', 'Data interception and theft', { def: ['interception'], pic: 'interception', text: 'The attacker wants information that they can use or sell, such as passwords and card details. Data that is not encrypted can be read straight away.' }),
    S('sql-injection', 'SQL injection', { def: ['sql-injection'], pic: 'sql-injection', text: 'It works when a website puts what you type straight into a database query. The condition 1=1 is always true, so every record matches.' }),
    K('explain-an-impact-on-the-school', { h: 'Explaining the effect of an attack', text: 'A good exam answer says what happens, and then what that means for a person or an organisation.' }),
  ],
  '1.4.2': [
    K('keywords-1-4-2', { h: 'Reducing the risk', text: 'No single measure stops every attack, so organisations use several together. In this school, a lock on the server room keeps thieves out. It does nothing about the shared password.', drop: ['blocks'] }),
    S('passwords-and-physical-security', 'Passwords and physical security', { def: ['password', 'physical-security'], blocks: [T('Measure | What it limits', 'Long, unique passwords | Brute-force attacks, because there are too many combinations', 'Locking an account after several wrong tries | Brute-force attacks', 'Locked doors, key cards and CCTV | Theft of equipment, and access by strangers', 'Locking your screen when you leave | Someone else using your account')] }),
    K('who-should-be-able-to-change-a-mark', { def: ['access-level'], text: 'A student and a teacher both sign in to the same system, but they are allowed to do different things. This limits the damage from a mistake or a stolen password.' }),
    K('why-use-more-than-one-control', { def: ['firewall', 'anti-malware'], pic: 'firewall', text: 'A firewall cannot stop malware that arrives on a USB drive, because it does not come through the network. Anti-malware software can. It must be updated often, because new malware appears every day.' }),
    K('explain-the-effect', { def: ['encryption'], text: 'Encryption does not stop someone from taking the data. It stops them from being able to read it. This protects messages on public Wi-Fi, and the files on a stolen laptop.' }),
    K('checking-the-protection', { def: ['pen-test'], pic: 'pen-test', text: 'The test only finds the weaknesses. The organisation must then fix them.' }),
    K('match-each-risk-to-a-control', { h: 'Matching each risk to a measure', text: 'Exam questions give you a situation. Name the measure, then say how it helps in that situation.' }),
  ],
  '1.5.1': [
    K('between-you-and-the-hardware', { h: 'What an operating system does', def: ['os'], text: '', last: [T('Job | In short', 'User interface | Lets you give commands and see results.', 'Memory management and multitasking | Shares RAM and CPU time between programs.', 'Peripheral management and drivers | Communicates with printers, screens and other devices.', 'User management | Controls who can sign in and what they can do.', 'File management | Organises files and folders.')] }),
    K('user-interface', { def: ['ui', 'gui', 'cli'], pic: 'gui-cli', text: '', last: [T('Interface | Good points | Weak points', 'GUI | Easy to learn, with no commands to remember | Uses more memory and CPU time', 'CLI | Fast for experts and uses few resources | Commands must be learned and typed exactly')] }),
    K('memory-management-and-multitasking', { def: ['memory-management', 'multitasking'], pic: 'multitasking', text: 'A program must be in RAM before the CPU can run it. The operating system gives each program its own space, so that programs do not change each other\'s data.' }),
    K('when-ram-is-full', { text: 'If RAM fills up, the operating system uses **virtual memory**. It moves data you are not using out to secondary storage. Lesson 1.2.1 explains why this can feel slow.' }),
    K('peripherals-and-drivers', { h: 'Peripherals and drivers', def: ['peripheral', 'driver'], text: '', last: [P('A printer is much slower than a CPU. The operating system keeps print jobs in a queue, so that you can carry on working while they print.')] }),
    K('managing-accounts-and-managing-files', { def: ['user-management', 'file-management', 'access-rights'], text: 'A teacher saves a quiz in a shared folder. The operating system looks after the file and the people who use it.' }),
  ],
  '1.5.2': [
    K('keywords-1-5-2', { h: 'What is utility software?', def: ['utility'], text: 'Many utilities come with the operating system. Looking after a computer in this way is sometimes called **housekeeping**.', drop: ['blocks'] }),
    K('which-utility-fits-the-task', { def: ['encryption-software', 'compression-software'], pic: 'compress-encrypt', text: '', drop: ['table'], last: [X('Compressing a file keeps it private.', 'Anyone can open a compressed file. To keep the contents private, encrypt the file.')] }),
    K('why-does-one-file-take-several-journeys-to-read', { h: 'Fragmentation and defragmentation', def: ['fragmentation', 'defragmentation'], text: 'When there is no single space large enough for a file, the disk splits it up. The read head then has to move to each part. In this example, file A is in blocks 1, 4 and 7.' }),
    K('why-the-drive-type-matters', { text: 'Do not defragment an SSD. It has no read head to move, so its files do not open any faster. The extra writing also wears the drive out sooner.' }),
  ],
  '1.6.1': [
    K('consider-different-viewpoints', { h: 'Five kinds of issue', def: ['stakeholder', 'ethical', 'legal', 'cultural', 'environmental', 'privacy'], pic: 'impact-types', text: 'One piece of technology can raise several issues at once. Face recognition in a school may be legal, but is it fair? Who can see the images?', drop: ['table'] }),
    S('culture-and-environment', 'Culture and the environment', { def: ['digital-divide'], blocks: [T('Impact | Good effects | Bad effects', 'Cultural | People can work from home and talk to family anywhere. | People without good access are left behind. Some people spend too long online.', 'Environmental | Fewer journeys and less paper are needed. | Devices and data centres use energy. Old devices become electronic waste.'), P('Repairing, reusing and recycling devices reduces electronic waste.')] }),
    K('which-law-applies-to-the-action', { h: 'Three laws to know', def: ['dpa', 'cma', 'cdpa'], pic: 'three-laws', text: 'Look at what the person did. The action tells you which law applies.', drop: ['table'] }),
    S('data-protection-principles', 'What the Data Protection Act asks for', { blocks: [P('The Act works together with the UK GDPR. An organisation that holds personal data must follow these principles.'), T('Personal data must be | In a school', 'used fairly and lawfully | Students and families are told why it is collected.', 'used only for the stated purpose | Phone numbers are not sold to a company.', 'limited to what is needed | The school does not collect data it will not use.', 'accurate and up to date | A new address is changed quickly.', 'kept no longer than needed | Old records are deleted.', 'kept secure | Records are encrypted and need a password.')] }),
    K('open-source-and-proprietary-licences', { def: ['licence', 'open-source', 'proprietary'], pic: 'licences', text: '', last: [X('Open source always means free of charge.', 'Open source means that you can see, change and share the code. Many open source programs are free, but a company may charge for support.')] }),
    K('reach-a-judgement', { h: 'Writing a balanced answer', text: 'The longer questions ask you to discuss an issue. Give good and bad points, write about different stakeholders, and finish with a judgement.\n\nFor face recognition in a school, you could say that it saves time. You could then say that a wrong match could mark a student absent.' }),
  ],
  '2.1.1': [
    K('which-thinking-skill-are-you-using', { h: 'What is computational thinking?', def: ['computational-thinking', 'decomposition', 'abstraction', 'algorithmic-thinking'], pic: 'thinking-skills', text: '', drop: ['table'] }),
    K('decompose-the-return-process', { text: 'The job of returning a library book can be split into three smaller jobs. Smaller jobs are easier to understand and test. Different people can work on them at the same time.' }),
    K('keep-only-the-details-you-need', { pic: 'abstraction-map', text: 'To record a returned book, the program needs its ID and whether it is damaged. The colour of the cover does not matter, so leave it out. Abstraction makes the program simpler to write and faster to run.' }),
    K('put-the-decisions-in-order', { text: 'Now plan the exact steps. The program checks the ID before it changes the record. It accepts only a book that it recognises.' }),
  ],
  '2.1.2': [
    K('keywords-2-1-2', { def: ['algorithm'], text: '"Charge the right amount" makes sense to a person who knows the price. A computer needs exact steps: read the number of meals, multiply it by 4 and show the result. You can write an algorithm as pseudocode, a flowchart or a program.', drop: ['blocks'] }),
    K('identify-the-input-process-and-output', { def: ['input', 'process', 'output'], pic: 'ipo', text: '', drop: ['table'] }),
    K('structure-diagram-or-flowchart', { def: ['structure-diagram'], pic: 'structure-lunch', text: '' }),
    K('write-the-steps-in-pseudocode', { text: 'This is the canteen algorithm in pseudocode. The arrow ← means "store the value on the right in the variable on the left".', last: [{ type: 'key_points', items: [{ term: 'cs-pseudocode' }, { term: 'cs-reference-language' }] }] }),
    K('draw-a-decision-in-a-flowchart', { def: ['flowchart'], pic: 'flowchart-symbols', text: 'This flowchart is for a shop that takes £5 off a bill of £50 or more.', drop: ['table'] }),
    K('apply-a-discount-once', { h: 'Selection after a loop', text: 'The same shop adds up three prices, then checks the discount. The IF is after the loop, so the discount is taken off only once.' }),
    K('trace-the-running-total', { def: ['trace-table'], text: 'Trace the algorithm for the prices £20, £15 and £15. Write a new row each time a value changes.' }),
    K('find-the-error', { h: 'Finding and fixing an error', text: 'Suppose the programmer writes **total > 50**. A bill of exactly £50 then gets no discount. This is a common error. Change it to **total >= 50**, then test £49, £50 and £51. The answers should be £49, £45 and £46.' }),
    K('put-one-decision-inside-another', { h: 'Nested selection' }),
    K('try-it-with-a-returned-book', { h: 'Try it: draw a flowchart' }),
  ],
  '2.1.3': [
    K('keywords-2-1-3', { def: ['search', 'sort'], text: 'Your librarian wants to find book 31. If the books are in order, the search can be much quicker.', drop: ['blocks'] }),
    K('linear-search', { def: ['linear-search'], pic: 'linear-search', text: 'Follow the search for book 31. This search can be slow if the list is long and the target is near the end.' }),
    K('binary-search', { def: ['binary-search'], text: 'Follow the search for book **31** again. This time it takes only two checks.' }),
    K('what-if-the-book-is-missing', { h: 'When the item is not there' }),
    K('recognise-a-search-in-code', { h: 'Binary search in Python', text: 'You do not need to learn this code for the exam. You should be able to recognise it and follow it. The part of the list still being searched is between low and high.' }),
    K('bubble-sort', { def: ['bubble-sort', 'pass'], pic: 'bubble-pass', text: '', drop: ['table'] }),
    K('when-does-bubble-sort-stop', { h: 'When does a bubble sort stop?', text: 'Keep making passes until one pass makes no swaps. Then the list is in order.', last: [P('After pass 3 the list is in order. One more pass makes no swaps, so the sort stops.')], drop: ['paragraphs'] }),
    K('insertion-sort', { def: ['insertion-sort'], pic: 'insertion-steps', text: '' }),
    K('merge-sort', { def: ['merge-sort'], pic: 'merge-tree', text: '', drop: ['table'], last: [P('To merge two lists, compare the first item of each list and take the smaller one. Repeat until both lists are empty.')] }),
    S('compare-the-algorithms', 'Comparing the algorithms', { blocks: [T('Algorithm | Good for | Watch out for', 'Linear search | Short lists and lists in any order | Slow on long lists', 'Binary search | Long lists that are in order | The list must be sorted first', 'Bubble sort | Very short lists. Simple to write. | Very slow on long lists', 'Insertion sort | Short lists, or lists that are nearly in order | Slow on long lists', 'Merge sort | Long lists | Needs extra memory')] }),
    K('recognise-the-method-in-code', { h: 'Recognising a sort in code', text: 'This code is one pass through a list. Look at which two items it compares.' }),
  ],
  '2.2.1': [
    K('keywords-2-2-1', { def: ['variable', 'constant', 'assignment'], pic: 'variable-box', text: 'The till uses a variable called **total** for the running total. It uses a constant called **LIMIT** for the £50 discount limit. Python programmers write constants in capital letters.', drop: ['blocks'] }),
    K('sequence-selection-and-iteration', { h: 'The three programming constructs', text: 'This program for the till uses all three constructs.', pic: 'constructs', last: [{ type: 'key_points', items: [{ term: 'cs-sequence' }, { term: 'cs-selection' }, { term: 'cs-iteration' }] }] }),
    K('trace-the-till', { h: 'Tracing the loop', text: 'Trace the till program for the prices £20, £15 and £15. In Python, range(3) gives 0, 1 and 2.' }),
    K('count-or-condition', { h: 'Two kinds of loop', text: 'This loop repeats until the user types L or R. Nobody knows how many times that will take.', last: [{ type: 'key_points', items: [{ term: 'cs-count-loop' }, { term: 'cs-condition-loop' }] }] }),
    K('does-the-loop-always-run', { h: 'DO UNTIL loops', text: 'A WHILE loop tests the condition first, so it might never run. A DO UNTIL loop tests at the end, so it always runs at least once.' }),
    K('read-python-operators', { h: 'Operators', def: ['arithmetic-operator', 'comparison-operator', 'boolean-operator'], text: 'One = gives a value to a variable. Two, ==, compares two values.' }),
    K('why-use-and-in-one-loop-and-or-in-the-other', { h: 'AND or OR in a loop?' }),
    K('use-div-and-mod-to-solve-different-problems', { text: 'A coach puts 17 players into teams of 5.', pic: 'div-mod', drop: ['worked'], last: [{ type: 'key_points', items: [{ term: 'cs-div' }, { term: 'cs-mod' }] }, P('Python writes DIV as // and MOD as %. For powers, Python uses ** and OCR Exam Reference Language uses ^.')] }),
    K('try-it-with-a-score', { h: 'Try it: pass or try again' }),
  ],
  '2.2.2': [
    K('choose-a-type-by-how-the-value-is-used', { h: 'The five data types', def: ['data-type', 'integer', 'real', 'boolean', 'character', 'string'], pic: 'data-types', text: '', drop: ['table'] }),
    K('keywords-2-2-2', { h: 'Choosing a data type', text: 'Ask what the program will do with the value. If it will calculate with it, use an integer or a real. If not, use a string.', drop: ['blocks'], last: [T('Data | Type | Reason', 'Number of missed sessions, 7 | Integer | The program adds to it.', 'Attendance, 96.5% | Real | It has a decimal part.', 'Student ID, 007 | String | An integer would lose the zeros.', 'Phone number | String | It starts with 0 and is never added up.', 'Present today? | Boolean | There are only two answers.')] }),
    K('convert-input-before-calculating', { text: 'In Python, input() always gives a string. With strings, + joins them. With numbers, + adds them. Convert the input before you calculate.', last: [{ type: 'definition', term: 'cs-casting' }] }),
    K('what-goes-wrong-if-you-convert-everything', { h: 'When casting goes wrong', text: 'Choose carefully what to convert. Some values should stay as strings, and some cannot be converted at all.' }),
    K('does-casting-change-the-original-variable', { h: 'Does casting change the variable?', text: 'No. int(text) gives you an integer to use, but the variable text still holds the string.' }),
  ],
  '2.2.3': [
    K('strings-and-random-choices', { h: 'Working with strings', text: 'Programs can join strings, measure them, change their case and take out part of them.', last: [{ type: 'key_points', items: [{ term: 'cs-concatenation' }, { term: 'cs-slicing' }] }] }),
    K('which-characters-does-the-slice-keep', { h: 'Slicing a string', text: 'Counting starts at 0. In RAP102A, index 0 holds R and index 3 holds 1. A slice stops **before** the second number.' }),
    K('one-and-two-dimensional-arrays', { text: 'Use an array to keep many values together, instead of making a new variable for each one. This code uses Python lists as arrays.', pic: 'arrays', first: [{ type: 'key_points', items: [{ term: 'cs-array' }, { term: 'cs-index' }, { term: 'cs-2d-array' }] }] }),
    K('read-a-database-table', { h: 'Fields, records and tables', def: ['field', 'record'], pic: 'table-parts', text: 'A music club keeps its tracks in a table called tblMusic. Each track has its own ID, so two songs can share a title. Track lengths are in minutes, as decimals.' }),
    K('use-a-two-dimensional-array-as-a-table', { h: 'Storing records in a 2D array' }),
    K('select-fields-and-filter-records', { h: 'SQL: SELECT, FROM and WHERE', text: 'The club wants the title and artist of every RnB track longer than three minutes.', last: [{ type: 'key_points', items: [{ term: 'cs-sql' }, { term: 'cs-select' }, { term: 'cs-from' }, { term: 'cs-where' }] }] }),
    K('trace-the-where-condition', { h: 'WHERE with AND', text: 'With **AND**, a record must pass both tests.' }),
    K('when-either-genre-is-acceptable', { h: 'WHERE with OR', text: 'With **OR**, a record needs to pass only one of the tests. This query finds Rap tracks and AfroBeats tracks.', drop: ['table'] }),
    K('try-it-with-tblmusic', { h: 'Try it: write a query', drop: ['table'] }),
    K('functions-and-procedures', { text: 'This program has one function and one procedure. Python uses **def** for both. Subprograms save you from writing the same code twice, and each one can be tested on its own.', pic: 'function-machine', first: [{ type: 'key_points', items: [{ term: 'cs-subprogram' }, { term: 'cs-function' }, { term: 'cs-procedure' }] }] }),
    K('follow-a-function-call', { h: 'Parameters and arguments', def: ['parameter', 'argument'], text: 'In grade(65), the argument 65 is passed to the parameter mark. The test is true, so the function returns "Pass". The procedure show_grade then prints it.' }),
    K('pass-an-array-into-a-function-and-return-a-new-one', { h: 'Local and global variables', text: 'The part of a program where a variable can be used is called its **scope**. This function gives every team five bonus points.', last: [{ type: 'key_points', items: [{ term: 'cs-local-variable' }, { term: 'cs-global-variable' }] }] }),
    K('choose-a-track-at-random', { h: 'Random numbers', text: 'randint gives a random integer. Both numbers in the brackets can be chosen. Here it picks one of three tracks, at index 0, 1 or 2.' }),
    K('read-and-save-text-files', { h: 'Reading and writing files', text: 'Variables are lost when a program ends. Save data in a file to keep it. In Python, **with** closes the file for you.', pic: 'file-steps', first: [{ type: 'definition', term: 'cs-file-handling' }], last: [T('Mode | What it does', '"r" | Reads the file.', '"w" | Writes a new file. Anything already in it is lost.', '"a" | Appends. New data is added at the end.')] }),
  ],
  '2.3.1': [
    K('keywords-2-3-1', { h: 'What is defensive design?', def: ['defensive-design', 'misuse'], text: 'A student might scan a library card instead of a book, or press Save twice. A good program expects this and gives a helpful message. It does not crash or change the wrong record.', drop: ['blocks'] }),
    K('decide-how-to-handle-bad-input', { h: 'Input validation', def: ['validation', 'range-check', 'type-check', 'presence-check', 'length-check', 'format-check'], text: '', drop: ['table'], last: [P('When a check fails, tell the user what is wrong and let them try again. For example: "Enter B, then three digits."')] }),
    K('keep-asking-until-the-input-is-valid', { h: 'Validation in a loop', text: 'A student can borrow 1 to 5 books. This loop repeats until the entry passes both checks.', pic: 'validation-gate' }),
    K('can-a-valid-order-still-be-wrong', { h: 'What validation cannot do', text: 'A takeaway lets you order 1 to 10 pizzas at £3 each. You want 2 but type 3. The entry passes every check, but it is still wrong. Validation checks that data is **sensible**, not that it is **correct**.' }),
    K('check-a-sign-in-decision', { h: 'Authentication', text: 'Both checks must pass, so the code uses **and**. The message is the same for a wrong username and a wrong password. It gives nothing away to an attacker.', first: [{ type: 'definition', term: 'cs-authentication' }] }),
    K('write-code-another-person-can-maintain', { h: 'Code that is easy to maintain', text: 'Another programmer may need to change your code in a year. Make it easy for them.', first: [{ type: 'definition', term: 'cs-maintainability' }], pic: 'clear-code', last: [T('Technique | How it helps', 'Comments | Explain what the code does and why.', 'Clear names | total tells you more than t.', 'Indentation | Shows which lines belong to a loop or an IF.', 'Subprograms | Each job is in one place, so it is changed only once.')] }),
  ],
  '2.3.2': [
    K('keywords-2-3-2', { h: 'Why programs are tested', def: ['testing'], text: 'The program for the club runs without crashing, but it turns away members aged 16. Only testing shows this. Decide what **should** happen before you run each test.', drop: ['blocks'] }),
    K('when-to-test', { h: 'Iterative and final testing', def: ['iterative-testing', 'final-testing'], pic: 'test-stages', text: '' }),
    K('find-and-fix-the-error', { h: 'Syntax and logic errors', text: 'The rule for the club was written as age < 16. That is a logic error. It should be age <= 16. The corrected code below accepts 11, 14 and 16.', first: [{ type: 'key_points', items: [{ term: 'cs-syntax-error' }, { term: 'cs-logic-error' }] }], pic: 'error-types' }),
    K('choose-data-that-tests-the-rule', { h: 'Four types of test data', def: ['normal-data', 'boundary-data', 'invalid-data', 'erroneous-data'], text: 'The club accepts whole-number ages from 11 to 16, including 11 and 16.', drop: ['table'] }),
    K('why-test-the-limit-itself', { h: 'Why boundary data matters', text: 'This table shows the results of the program with the error, age < 16. The normal test passes. Only the boundary test finds the mistake.' }),
    K('test-a-different-rule', { h: 'Completing a test plan', text: 'A takeaway accepts orders of 1 to 10 pizzas at £3 each. A test plan lists the data, the reason for it and the expected result.' }),
  ],
  '2.4.1': [
    K('keywords-2-4-1', { h: 'Boolean logic and gates', def: ['boolean-logic', 'logic-gate'], text: 'If there is paper but no ink, A is 1 and B is 0. The printer needs both, so the output Q is 0.', drop: ['blocks'] }),
    K('and-or-and-not', { h: 'AND, OR and NOT', text: 'Learn the three symbols. AND is shaped like a D. OR has a curved back and a point. NOT is a triangle with a small circle.', drop: ['paragraphs'], first: [{ type: 'key_points', items: [{ term: 'cs-and' }, { term: 'cs-or' }, { term: 'cs-not' }] }] }),
    K('truth-tables', { def: ['truth-table'], text: 'Count up in binary to list the inputs: 00, 01, 10, 11. Then no row is missed. In this table, A is paper and B is ink.' }),
    K('combining-gates', { def: ['logic-diagram'], pic: 'and-not-circuit', text: 'A door opens if the pass is valid (A) and the door is not locked (B). This is written **Q = A AND (NOT B)**. Work out the part in brackets first.' }),
    K('build-the-truth-table-one-gate-at-a-time', { h: 'Three inputs', text: 'A streetlight is on when it is dark **D** and there is movement **M**, or when the override **O** is on. Three inputs need 2 × 2 × 2 = 8 rows. Work out **D AND M** first.' }),
    K('try-a-different-circuit', { h: 'Try it: which gate?' }),
  ],
  '2.5.1': [
    K('keywords-2-5-1', { h: 'Why translators are needed', def: ['source-code', 'machine-code', 'translator'], text: 'You can read score = score + 5, but a CPU cannot. A CPU can carry out only machine code, so a translator converts the program.', drop: ['blocks'] }),
    K('high-level-and-low-level-languages', { h: 'High-level and low-level languages', def: ['high-level', 'low-level', 'assembly'], pic: 'language-levels', text: '' }),
    K('what-does-the-processor-actually-run', { h: 'Comparing the languages', text: '', drop: ['table'], last: [T('Feature | High-level | Low-level', 'Reading and writing it | Easier, because it is close to English | Harder, with many short instructions', 'Finding errors | Easier | Harder', 'Moving to another type of CPU | Often works after translating again | Must be written again', 'Control of the hardware | Little direct control | Full control', 'Speed and memory | May be slower and use more memory | Can be very fast and use little memory')] }),
    K('compiler-or-interpreter', { h: 'Compilers and interpreters', def: ['compiler', 'interpreter'], text: '', drop: ['table'], last: [T('Question | Compiler | Interpreter', 'When does it translate? | The whole program, before it runs | One line at a time, as it runs', 'When are errors shown? | All together, after it has checked the program | One at a time, when it reaches the line', 'Is the translator needed to run it? | No, only the executable file | Yes, every time', 'How fast does it run? | Faster, because it is already translated | Slower, because it translates as it runs')] }),
    K('which-translator-fits-the-job', { text: 'An interpreter is helpful while you write a program, because you can change a line and run it at once. A compiler is better for the finished program. It runs faster, and users do not see your source code.' }),
  ],
  '2.5.2': [
    K('keywords-2-5-2', { h: 'What is an IDE?', def: ['ide'], pic: 'ide-window', text: 'The till shows £50 instead of £45, and there is no error message. An IDE has tools that help you find out why.', drop: ['blocks'] }),
    K('tools-in-an-ide', { h: 'The tools in an IDE', def: ['editor', 'error-diagnostics', 'runtime', 'translator'], text: '', drop: ['table'] }),
    K('use-a-breakpoint', { h: 'Breakpoints', text: 'The till should take £5 off any bill of £50 or more. Set a breakpoint on line 2, so that the program pauses there. Then check the value of total.', first: [{ type: 'definition', term: 'cs-breakpoint' }] }),
    K('watch-the-value-change', { h: 'Running one line at a time', text: 'Running a program one line at a time is called **stepping**. With a total of £50, the test **total > 50** is false, so the discount is skipped. Compare it with the corrected test.' }),
    K('build-and-test-a-second-discount-rule', { h: 'Try it: find the mistake' }),
  ],
};
/** Fixes to parts that stay. */
export const CODE: Record<string, string> = {
  // The sum in the code box did not match the working beside it.
  '1.2.4/add-from-right-to-left': '  00000111   (7)\n+ 00000011   (3)\n  00001010   (10)',
};
/** Kept paragraphs with new wording: the old text, then the new. */
export const WORDS: [string, string][] = [
  ['From left to right, the hard disk drive (HDD) uses magnetic storage, the USB flash drive uses solid-state storage and the DVD uses optical storage.', 'From left to right: a hard disk drive (magnetic), a USB flash drive (solid state) and a DVD (optical).'],
  ['the arithmetic logic unit (ALU) adds 5 to 20', 'the ALU adds 5 to 20'],
  ['Resetting total at the start of each row gives 27 and 37. Reset it only once before both loops and the second output would be 64.', 'The total goes back to 0 at the start of each row, so the output is 27 and then 37.'],
  ['Pupils', 'Students'], ['pupils', 'students'], ['Pupil', 'Student'], ['pupil', 'student'],
];

/** The first lesson of each topic: what it is about, in one picture, and what comes next. */
export const INTROS: Record<string, { title?: string; lead?: string; h: string; def: string[]; text: string; pic: string; keep?: string; rows: string[] }> = {
  '1.1': { h: 'What is systems architecture?', def: ['cpu'], text: '**Systems architecture** means the parts of a computer and how they work together. In the game, the CPU adds 5 to your score. RAM holds the score and the instructions while you play.', pic: 'computer-parts', rows: ['1.1.1 CPU architecture | What is inside a CPU, and how does it run a program?', '1.1.2 CPU performance | Why are some CPUs faster than others?', '1.1.3 Embedded systems | Why is there a computer inside a washing machine?'] },
  '1.2': { h: 'Memory and storage', def: ['primary-storage', 'secondary-storage'], text: 'Your new paragraph was in RAM, which is primary storage, so the power cut wiped it. The saved copy was in secondary storage, so it was safe.', pic: 'keep:what', rows: ['1.2.1 Primary storage | What do RAM, ROM and virtual memory do?', '1.2.2 Secondary storage | Which storage device suits each job?', '1.2.3 Units of data | How many photos fit on a memory stick?', '1.2.4 Data representation | How are numbers, text, images and sound stored in binary?', '1.2.5 Compression | How can a file be made smaller?'] },
  '1.3': { h: 'What is networking?', def: ['network'], text: '**Networking** means connecting devices so that they can communicate and share. The thirty computers share one printer. They can also share files, software and an Internet connection.', pic: 'keep:what', rows: ['1.3.1 Networks and topologies | How are networks built, and what slows them down?', '1.3.2 Network hardware, protocols and layers | What rules do devices follow to understand each other?'] },
  '1.4': { h: 'What is network security?', def: ['threat', 'vulnerability'], text: '**Network security** means protecting devices, networks and data from people who should not have access. The unlocked computer was a weakness, and someone used it. Many attacks work by finding a weakness.', pic: 'keep:what', rows: ['1.4.1 Threats | How do attackers get in, and what do they want?', '1.4.2 Prevention | How can each attack be stopped or limited?'] },
  '1.5': { h: 'What is systems software?', def: ['os', 'utility'], text: '**Systems software** runs and looks after the computer. **Application software** does a job for the user, such as writing an essay. The operating system lets your essay, your music and the printer share one computer.', pic: 'keep:what', rows: ['1.5.1 Operating systems | How does one computer run many programs?', '1.5.2 Utility software | How do you keep a computer secure and tidy?'] },
  '1.6': { h: 'How does technology affect people?', def: ['stakeholder'], text: 'Every new technology helps some people and may cause problems for others. The face recognition system saves teachers time. It may be unfair to a student it does not recognise.', pic: 'keep:what', rows: ['1.6.1 Impacts, legislation and licences | Is it right, is it legal, and who is affected?'] },
  '2.1': { h: 'What is an algorithm?', def: ['algorithm'], text: 'The rule says £20 **or more**, so a booking of exactly £20 gets the discount. An algorithm must be exact, so that a computer always makes the right choice.', pic: 'keep:what', rows: ['2.1.1 Computational thinking | How do you break a problem down?', '2.1.2 Designing and tracing algorithms | How do you write an algorithm and check it?', '2.1.3 Searching and sorting | How does a computer find things and put them in order?'] },
  '2.2': { h: 'What is programming?', def: ['variable'], text: '**Programming** means writing instructions that a computer can follow, then testing and improving them. The quiz keeps the score in a variable. The program changes it after each correct answer.', pic: 'keep:what', rows: ['2.2.1 Programming fundamentals | How do programs store values, choose and repeat?', '2.2.2 Data types | Why is "3" different from 3?', '2.2.3 Additional programming techniques | How do you use arrays, files, SQL and subprograms?'] },
  '2.3': { h: 'What makes a program robust?', def: ['defensive-design', 'testing'], text: 'A **robust** program keeps working when something unexpected happens. When you type "two", the pizza website should ask you for a number. It should not crash.', pic: 'keep:what', rows: ['2.3.1 Defensive design | How do you prepare for mistakes and misuse?', '2.3.2 Testing | How do you prove that a program works?'] },
  '2.4': { h: 'What is Boolean logic?', def: ['boolean-logic'], text: 'The printer is ready only if there is paper **and** ink. A computer makes this kind of decision with tiny circuits called logic gates.', pic: 'keep:what', rows: ['2.4.1 Boolean logic | How do AND, OR and NOT control a circuit?'] },
  '2.5': { h: 'How does a computer run a program?', def: ['source-code', 'machine-code'], text: 'You write print(2 + 3) in Python, but a CPU understands only machine code. Special software translates your program so that it can run.', pic: 'keep:what', rows: ['2.5.1 Languages and translators | How is your code turned into machine code?', '2.5.2 Integrated development environments | Which tools help you write and fix programs?'] },
};
