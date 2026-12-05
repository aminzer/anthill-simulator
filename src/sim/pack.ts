/**
 * Compact, JSON-friendly encodings for the big per-cell arrays, so a saved
 * world is a few hundred kilobytes instead of several megabytes.
 */

/** Run-length encodes whole numbers as [value, count, value, count, …]. */
export function packRuns(values: ArrayLike<number>): number[] {
  const runs: number[] = [];
  const length = values.length;
  let i = 0;
  while (i < length) {
    const value = values[i];
    let end = i + 1;
    while (end < length && values[end] === value) end++;
    runs.push(value, end - i);
    i = end;
  }
  return runs;
}

/** Fills target from packRuns output. Throws if the runs do not cover it exactly. */
export function unpackRuns<T extends { length: number; fill(value: number, start: number, end: number): unknown }>(
  runs: readonly number[],
  target: T,
): T {
  let at = 0;
  for (let i = 0; i + 1 < runs.length; i += 2) {
    const count = runs[i + 1];
    if (!Number.isInteger(count) || count <= 0 || at + count > target.length) throw new Error('bad run length');
    target.fill(runs[i], at, at + count);
    at += count;
  }
  if (at !== target.length) throw new Error('runs do not cover the array');
  return target;
}

/** A mostly-empty array of floats: where its non-zero stretches are, and their values. */
export interface PackedFloats {
  /** [start, length, start, length, …] of each stretch of non-zero values. */
  runs: number[];
  /** The values of those stretches end to end, as base64 of little-endian 32-bit floats. */
  data: string;
}

export function packFloats(values: Float32Array): PackedFloats {
  const runs: number[] = [];
  let kept = 0;
  for (let i = 0; i < values.length; ) {
    if (values[i] === 0) {
      i++;
      continue;
    }
    let end = i + 1;
    while (end < values.length && values[end] !== 0) end++;
    runs.push(i, end - i);
    kept += end - i;
    i = end;
  }

  const dense = new Float32Array(kept);
  let at = 0;
  for (let i = 0; i < runs.length; i += 2) {
    dense.set(values.subarray(runs[i], runs[i] + runs[i + 1]), at);
    at += runs[i + 1];
  }
  return { runs, data: toBase64(new Uint8Array(dense.buffer)) };
}

/** Fills target from packFloats output; everything outside the stretches becomes zero. */
export function unpackFloats(packed: PackedFloats, target: Float32Array): Float32Array {
  const bytes = fromBase64(packed.data);
  if (bytes.length % 4 !== 0) throw new Error('bad float data');
  const dense = new Float32Array(bytes.buffer, 0, bytes.length / 4);
  target.fill(0);
  let at = 0;
  for (let i = 0; i + 1 < packed.runs.length; i += 2) {
    const start = packed.runs[i];
    const length = packed.runs[i + 1];
    if (!Number.isInteger(start) || !Number.isInteger(length) || start < 0 || length <= 0) throw new Error('bad stretch');
    if (start + length > target.length || at + length > dense.length) throw new Error('stretch out of range');
    target.set(dense.subarray(at, at + length), start);
    at += length;
  }
  if (at !== dense.length) throw new Error('float data left over');
  return target;
}

const CHUNK = 0x8000;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
