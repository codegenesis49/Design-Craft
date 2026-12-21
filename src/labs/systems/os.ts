// Operating Systems Lab model (J277 1.5.1). The simulated desktop raises
// events; each is handled by one of the five OS functions in the
// specification, and the activity monitor shows which one and why.

export type OsFunction = 'ui' | 'memory' | 'peripherals' | 'users' | 'files';

export const OS_FUNCTIONS: { id: OsFunction; name: string; short: string; detail: string }[] = [
  { id: 'ui', name: 'User interface', short: 'Lets people interact with the computer', detail: 'Provides a way to give commands and see results: a graphical user interface (windows, icons, menus, pointer), a command line, or touch and voice.' },
  { id: 'memory', name: 'Memory management and multitasking', short: 'Shares RAM and CPU time between programs', detail: 'Decides where each program goes in RAM, moves data to virtual memory when RAM is full, frees memory when programs close and switches the CPU between programs so they appear to run at once.' },
  { id: 'peripherals', name: 'Peripheral management and drivers', short: 'Controls input, output and storage devices', detail: 'Uses device drivers to translate between the operating system and each device, and manages data moving to and from peripherals, for example by buffering print jobs.' },
  { id: 'users', name: 'User management', short: 'Controls who can use the computer and what they can do', detail: 'Creates and removes user accounts, checks usernames and passwords, and sets access rights so users can only reach the files and settings they are allowed to.' },
  { id: 'files', name: 'File management', short: 'Organises files and folders', detail: 'Stores files in folders, names, moves, copies and deletes them, and keeps track of where each file is on secondary storage.' },
];
export const osFunction = (id: OsFunction) => OS_FUNCTIONS.find((f) => f.id === id)!;

export type OsEvent = { id: string; action: string; handledBy: OsFunction; what: string };

/** Things the pupil can do on the simulated desktop, and how the OS handles them. */
export const OS_EVENTS: Record<string, OsEvent> = {
  login: { id: 'login', action: 'Log in as a pupil', handledBy: 'users', what: 'Checked the username and password against the user accounts, then loaded this user\'s settings and access rights.' },
  loginFail: { id: 'loginFail', action: 'Wrong password', handledBy: 'users', what: 'Refused access because the password did not match the account.' },
  open: { id: 'open', action: 'Open a program', handledBy: 'memory', what: 'Found free space in RAM, loaded the program from storage into it and gave it a share of CPU time.' },
  switchApp: { id: 'switchApp', action: 'Switch between programs', handledBy: 'memory', what: 'Scheduled CPU time between the running programs. Each gets tiny time slices, so they all appear to run at once (multitasking).' },
  close: { id: 'close', action: 'Close a program', handledBy: 'memory', what: 'Freed the program\'s RAM so other programs can use it.' },
  click: { id: 'click', action: 'Click an icon / drag a window', handledBy: 'ui', what: 'The graphical user interface turned the mouse click into a command and redrew the screen.' },
  theme: { id: 'theme', action: 'Change the screen to dark mode', handledBy: 'ui', what: 'Changed how the user interface looks, a user preference.' },
  printer: { id: 'printer', action: 'Plug in a printer', handledBy: 'peripherals', what: 'Detected a new device and installed its driver, the program that translates between the OS and the printer.' },
  print: { id: 'print', action: 'Print a document', handledBy: 'peripherals', what: 'Sent the document to the print queue (a buffer) so you can keep working while the slower printer prints.' },
  usb: { id: 'usb', action: 'Plug in a USB flash drive', handledBy: 'peripherals', what: 'Recognised the storage device using its driver and made it available as a new drive.' },
  save: { id: 'save', action: 'Save a file in a folder', handledBy: 'files', what: 'Named the file, recorded its folder and found space for it on secondary storage.' },
  move: { id: 'move', action: 'Move a file to another folder', handledBy: 'files', what: 'Updated where the file is listed. The data on the disk did not need to move.' },
  delete: { id: 'delete', action: 'Delete a file', handledBy: 'files', what: 'Removed the file from its folder (to the recycle bin) and marked its space as free.' },
  denied: { id: 'denied', action: 'Open the teacher\'s folder', handledBy: 'users', what: 'Blocked: a pupil account does not have access rights to this folder.' },
};

/** Round-robin scheduler for the multitasking visual. */
export function schedule(processes: string[], slices: number) {
  const out: string[] = [];
  if (!processes.length) return out;
  for (let i = 0; i < slices; i++) out.push(processes[i % processes.length]);
  return out;
}
