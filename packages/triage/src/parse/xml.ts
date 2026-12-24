import { SaxesParser } from 'saxes'
import { ParseError } from './parseError.ts'

export interface XmlElement {
  name: string
  attributes: Record<string, string>
  children: XmlElement[]
  /** The text directly inside it, not its children's. */
  text: string
}

// Control characters XML 1.0 forbids, written as they are or as a reference: runners leave
// terminal colors in, and a strict parser would refuse the whole report for one.
// oxlint-disable-next-line no-control-regex -- control characters are what this looks for
const FORBIDDEN = /[\0-\x08\x0B\x0C\x0E-\x1F]|&#(?:0*(?:[0-8]|1[124-9]|2\d|3[01])|x0*(?:[0-8bcef]|1[0-9a-f]));/gi

/**
 * Reads XML into a tree. saxes is strict and never fetches or expands anything: an entity the
 * file defines for itself is an error, so a small file can't grow into a huge one.
 */
export function readXml(text: string): XmlElement {
  const top: XmlElement = { name: '', attributes: {}, children: [], text: '' }
  const open = [top]
  const parser = new SaxesParser()
  parser.on('opentag', ({ name, attributes }) => {
    const element: XmlElement = { name, attributes, children: [], text: '' }
    open[open.length - 1].children.push(element)
    open.push(element)
  })
  parser.on('closetag', () => {
    open.pop()
  })
  const addText = (more: string) => {
    open[open.length - 1].text += more
  }
  parser.on('text', addText)
  parser.on('cdata', addText)
  parser.on('error', (error) => {
    throw new ParseError(`not valid XML: ${error.message}`)
  })
  parser.write(text.replace(FORBIDDEN, '')).close()
  return top.children[0]
}
