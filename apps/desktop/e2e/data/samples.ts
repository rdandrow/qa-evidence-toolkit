import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export interface Sample {
  /** Absolute path, for a file input. */
  path: string
  name: string
  /** Read from the PNG itself, so a regenerated sample can't disagree with its spec. */
  width: number
  height: number
}

function sample(name: string): Sample {
  const path = fileURLToPath(new URL(`../../fixtures/${name}`, import.meta.url))
  const header = readFileSync(path).subarray(0, 24)
  // A PNG starts with an 8-byte signature and the IHDR chunk: width and height at 16 and 20.
  return { path, name, width: header.readUInt32BE(16), height: header.readUInt32BE(20) }
}

/** The original pair: same size, a button that moved and changed color. */
export const pair = { expected: sample('expected.png'), actual: sample('actual.png') }
/** Very different aspect ratios: a phone capture beside a desktop one. */
export const mixed = { expected: sample('phone.png'), actual: sample('desktop.png') }
/** Two tall phone captures: together taller than wide enough for the height limit to set the scale. */
export const tall = { expected: sample('phone.png'), actual: sample('trio-figma.png') }
/** Large retina captures. */
export const retina = { expected: sample('retina-expected.png'), actual: sample('retina-actual.png') }

/** A mock beside two captures of it, all of different sizes and shapes. */
export const trio = { figma: sample('trio-figma.png'), ios: sample('trio-ios.png'), web: sample('desktop.png') }

export type SamplePair = typeof pair
