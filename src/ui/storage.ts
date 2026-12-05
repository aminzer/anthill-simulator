import type { SaveData } from '../sim/save';

const SLOT = 'anthill-save';
const SLOT_INFO = 'anthill-save-info';

/** What is known about the save kept in the browser without reading all of it. */
export interface SlotInfo {
  seed: number;
  tick: number;
}

/** Keeps a save in the browser's own storage. Throws if the browser will not have it. */
export function writeSlot(data: SaveData): void {
  const info: SlotInfo = { seed: data.seed, tick: data.tick };
  localStorage.setItem(SLOT, JSON.stringify(data));
  localStorage.setItem(SLOT_INFO, JSON.stringify(info));
}

/** The save kept in the browser, unchecked, or null if there is none. */
export function readSlot(): unknown {
  try {
    const text = localStorage.getItem(SLOT);
    return text === null ? null : (JSON.parse(text) as unknown);
  } catch {
    return null;
  }
}

export function slotInfo(): SlotInfo | null {
  try {
    const text = localStorage.getItem(SLOT_INFO);
    if (text === null || localStorage.getItem(SLOT) === null) return null;
    const info = JSON.parse(text) as Partial<SlotInfo>;
    return typeof info.seed === 'number' && typeof info.tick === 'number' ? { seed: info.seed, tick: info.tick } : null;
  } catch {
    return null;
  }
}

/** Hands a save to the user as a file to keep. */
export function download(data: SaveData, fileName: string): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before the address stops working.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The contents of a file the user picked, parsed but unchecked. Throws if it is not JSON. */
export async function readFile(file: File): Promise<unknown> {
  return JSON.parse(await file.text()) as unknown;
}
