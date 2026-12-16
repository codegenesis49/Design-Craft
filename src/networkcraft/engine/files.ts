// File transfers between virtual devices. The simulator decides whether a
// transfer succeeds (power, cables, addressing, routing, sharing,
// permissions); only then is the file written into the other device's
// state. A failed transfer never creates a destination file.

import { updateDevice } from './devices';
import type { Outcome, Simulator } from './sim';
import type { LocalFolder, Topology, VFile } from './types';

export type Transfer = { outcome: Outcome; topology: Topology };

const put = (files: VFile[], f: VFile) => [
  ...files.filter((x) => !(x.name === f.name && x.folder === f.folder)),
  f,
];

/** Copy a file from another device's shared folder into a local folder. */
export function downloadFile(
  topo: Topology,
  sim: Simulator,
  sourceId: string,
  target: string,
  folder: string,
  file: string,
  into: LocalFolder = 'Received Files',
): Transfer {
  const outcome = sim.fetchFile(sourceId, target, folder, file);
  if (!outcome.ok || !outcome.file || !outcome.from)
    return { outcome, topology: topo };
  const remote = topo.devices.find((d) => d.id === outcome.from)!;
  const copy: VFile = {
    name: outcome.file.name,
    text: outcome.file.text,
    folder: into,
    from: { id: remote.id, name: remote.name },
  };
  return {
    outcome,
    topology: updateDevice(topo, sourceId, (d) => ({
      ...d,
      files: put(d.files ?? [], copy),
    })),
  };
}

/** Send a local file into another device's shared folder. */
export function uploadFile(
  topo: Topology,
  sim: Simulator,
  sourceId: string,
  target: string,
  folder: string,
  file: VFile,
): Transfer {
  const outcome = sim.putFile(sourceId, target, folder, file);
  const destId = (outcome as { device?: string }).device;
  if (!outcome.ok || !destId) return { outcome, topology: topo };
  const src = topo.devices.find((d) => d.id === sourceId)!;
  const copy: VFile = {
    name: file.name,
    text: file.text,
    from: { id: src.id, name: src.name },
  };
  return {
    outcome,
    topology: updateDevice(topo, destId, (d) => ({
      ...d,
      sharing: {
        ...d.sharing!,
        folders: d.sharing!.folders.map((f) =>
          f.name === folder ? { ...f, files: put(f.files, copy) } : f,
        ),
      },
    })),
  };
}

/** Files on a device that really arrived from another device. */
export function receivedFiles(topo: Topology, deviceId: string) {
  const d = topo.devices.find((x) => x.id === deviceId);
  if (!d) return [];
  return [
    ...(d.files ?? []),
    ...(d.sharing?.folders.flatMap((f) => f.files) ?? []),
    ...(d.services?.ftp?.files ?? []),
  ].filter((f) => f.from && f.from.id !== deviceId);
}

/** Download a file from an FTP server into a local folder. */
export function ftpDownload(
  topo: Topology,
  sim: Simulator,
  sourceId: string,
  target: string,
  login: { user: string; password: string },
  file: string,
  into: LocalFolder = 'Received Files',
): Transfer {
  const outcome = sim.ftpGet(
    sourceId,
    target,
    login.user,
    login.password,
    file,
  );
  if (!outcome.ok || !outcome.file || !outcome.device)
    return { outcome, topology: topo };
  const remote = topo.devices.find((d) => d.id === outcome.device)!;
  const copy: VFile = {
    ...outcome.file,
    folder: into,
    from: { id: remote.id, name: remote.name, via: 'FTP' },
  };
  return {
    outcome,
    topology: updateDevice(topo, sourceId, (d) => ({
      ...d,
      files: put(d.files ?? [], copy),
    })),
  };
}

/** Upload a local file to an FTP server that allows uploads. */
export function ftpUpload(
  topo: Topology,
  sim: Simulator,
  sourceId: string,
  target: string,
  login: { user: string; password: string },
  file: VFile,
): Transfer {
  const outcome = sim.ftpPut(
    sourceId,
    target,
    login.user,
    login.password,
    file,
  );
  if (!outcome.ok || !outcome.device) return { outcome, topology: topo };
  const src = topo.devices.find((d) => d.id === sourceId)!;
  const copy: VFile = {
    name: file.name,
    text: file.text,
    from: { id: src.id, name: src.name, via: 'FTP' },
  };
  return {
    outcome,
    topology: updateDevice(topo, outcome.device, (d) => ({
      ...d,
      services: {
        ...d.services,
        ftp: { ...d.services!.ftp!, files: put(d.services!.ftp!.files, copy) },
      },
    })),
  };
}
