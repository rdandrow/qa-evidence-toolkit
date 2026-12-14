import { describe, expect, it } from 'vitest'
import { redact } from '../redaction/redact.ts'
import { trimHar } from './trimHar.ts'

/** One request and its response, as a browser's network panel saves it, full of secrets. */
function entry(overrides: Record<string, unknown> = {}) {
  return {
    pageref: 'page_1',
    startedDateTime: '2026-12-13T10:00:00.000Z',
    time: 182.5,
    serverIPAddress: '203.0.113.7',
    connection: '443',
    request: {
      method: 'POST',
      url: 'https://shop.example.test/api/cart?id=12',
      httpVersion: 'HTTP/2',
      headers: [
        { name: 'Authorization', value: 'Bearer abc.def.ghi' },
        { name: 'Content-Type', value: 'application/json' },
        { name: 'X-Api-Key', value: 'k-123' },
      ],
      queryString: [{ name: 'id', value: '12' }],
      cookies: [{ name: 'session', value: 's3cr3t' }],
      headersSize: 412,
      bodySize: 27,
      postData: { mimeType: 'application/json', text: '{"password":"hunter2"}' },
    },
    response: {
      status: 500,
      statusText: 'Internal Server Error',
      httpVersion: 'HTTP/2',
      headers: [
        { name: 'content-type', value: 'application/json; charset=utf-8' },
        { name: 'Set-Cookie', value: 'session=s3cr3t; HttpOnly' },
      ],
      cookies: [{ name: 'session', value: 's3cr3t' }],
      content: { size: 51, mimeType: 'application/json; charset=utf-8', text: '{"error":"user bob@example.test"}' },
      redirectURL: 'https://shop.example.test/login?next=secret',
      headersSize: 220,
      bodySize: 51,
    },
    cache: { beforeRequest: null },
    timings: { blocked: 1, dns: 2, connect: 3, ssl: 1.5, send: 0.5, wait: 170, receive: 5.5 },
    _initiator: { type: 'script', url: 'https://shop.example.test/app.js' },
    ...overrides,
  }
}

function har(entries: unknown[] = [entry()]) {
  return JSON.stringify({
    log: {
      version: '1.2',
      creator: { name: 'WebInspector', version: '537.36' },
      browser: { name: 'Chrome', version: '140' },
      pages: [{ id: 'page_1', title: 'Cart for bob@example.test', startedDateTime: '2026-12-13T10:00:00.000Z', pageTimings: {} }],
      entries,
    },
  })
}

const trimmed = (text = har()) => JSON.parse(trimHar(text))

describe('trimHar', () => {
  it('keeps each entry’s method, URL, status, timings, and content types and sizes', () => {
    const [kept] = trimmed().log.entries
    expect(kept).toEqual({
      startedDateTime: '2026-12-13T10:00:00.000Z',
      time: 182.5,
      request: {
        method: 'POST',
        url: 'https://shop.example.test/api/cart?id=12',
        httpVersion: 'HTTP/2',
        headers: [{ name: 'Content-Type', value: 'application/json' }],
        queryString: [],
        cookies: [],
        headersSize: -1,
        bodySize: 27,
      },
      response: {
        status: 500,
        statusText: '',
        httpVersion: 'HTTP/2',
        headers: [{ name: 'content-type', value: 'application/json; charset=utf-8' }],
        cookies: [],
        content: { size: 51, mimeType: 'application/json; charset=utf-8' },
        redirectURL: '',
        headersSize: -1,
        bodySize: 51,
      },
      cache: {},
      timings: { blocked: 1, dns: 2, connect: 3, ssl: 1.5, send: 0.5, wait: 170, receive: 5.5 },
    })
  })

  it('leaves out every header but Content-Type, the cookies, the bodies, and the pages', () => {
    const text = trimHar(har())
    for (const gone of ['Authorization', 'abc.def.ghi', 'X-Api-Key', 's3cr3t', 'hunter2', 'bob@example.test', '203.0.113.7', 'next=secret', 'app.js', 'Cart for', 'WebInspector', 'Chrome']) {
      expect(text).not.toContain(gone)
    }
    expect(trimmed().log).toEqual({
      version: '1.2',
      creator: { name: 'QA Evidence Toolkit', version: '' },
      entries: [expect.any(Object)],
    })
  })

  it('takes a request’s content type from its body when no header says it', () => {
    const request = { ...entry().request, headers: [] }
    const [kept] = trimmed(har([entry({ request })])).log.entries
    expect(kept.request.headers).toEqual([{ name: 'Content-Type', value: 'application/json' }])
  })

  it('gives a missing number as -1 and a missing text as empty, as HAR does for unknown values', () => {
    const [kept] = trimmed(har([{ request: { method: 'GET', url: 'https://example.test/' }, response: { status: 204 } }])).log.entries
    expect(kept).toEqual({
      startedDateTime: '',
      time: -1,
      request: { method: 'GET', url: 'https://example.test/', httpVersion: '', headers: [], queryString: [], cookies: [], headersSize: -1, bodySize: -1 },
      response: {
        status: 204,
        statusText: '',
        httpVersion: '',
        headers: [],
        cookies: [],
        content: { size: -1, mimeType: '' },
        redirectURL: '',
        headersSize: -1,
        bodySize: -1,
      },
      cache: {},
      timings: { send: -1, wait: -1, receive: -1 },
    })
  })

  it('keeps a value only when it has the type HAR gives it', () => {
    const odd = entry({
      time: '182',
      request: { method: 42, url: { href: 'x' }, headers: [{ name: 'Content-Type', value: 7 }, 'junk'] },
      response: { status: '500', content: { size: 'big', mimeType: null } },
      timings: { wait: 'slow', dns: 2, extra: 9 },
    })
    const [kept] = trimmed(har([odd])).log.entries
    expect(kept.time).toBe(-1)
    expect(kept.request).toMatchObject({ method: '', url: '', headers: [] })
    expect(kept.response).toMatchObject({ status: -1, content: { size: -1, mimeType: '' } })
    expect(kept.timings).toEqual({ dns: 2, send: -1, wait: -1, receive: -1 })
  })

  it('writes one field to a line, so each URL is read by the redaction on its own', () => {
    const text = trimHar(har())
    expect(text).toContain('\n        "request": {')
    expect(text.endsWith('\n')).toBe(true)
    const urlLine = text.split('\n').find((line) => line.includes('"url"'))
    expect(urlLine?.trim()).toBe('"url": "https://shop.example.test/api/cart?id=12",')
  })

  it('leaves a secret in a kept URL for the redaction to find', () => {
    const request = { ...entry().request, url: 'https://shop.example.test/reset?token=abc123' }
    const { text, matches } = redact(trimHar(har([entry({ request })])))
    expect(matches.map((m) => m.ruleId)).toEqual(['url-token'])
    expect(text).not.toContain('abc123')
  })

  it('keeps an empty log', () => {
    expect(trimmed(har([])).log.entries).toEqual([])
  })

  it.each([
    ['text that isn’t JSON', 'not json', 'It isn’t JSON'],
    ['JSON that isn’t an object', '[1, 2]', 'It has no log of entries'],
    ['a log without entries', '{"log":{"version":"1.2"}}', 'It has no log of entries'],
    ['entries that aren’t a list', '{"log":{"entries":{}}}', 'It has no log of entries'],
    ['an entry that isn’t an object', '{"log":{"entries":[1]}}', 'Entry 1 isn’t a request'],
    ['an entry without a request', '{"log":{"entries":[{"response":{}}]}}', 'Entry 1 isn’t a request'],
  ])('refuses %s, and says why', (_, text, reason) => {
    expect(() => trimHar(text)).toThrow(`Not a HAR file. ${reason}.`)
  })
})
