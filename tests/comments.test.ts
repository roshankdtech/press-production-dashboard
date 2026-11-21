import { describe, expect, it, vi } from 'vitest'
import config from '../public/config.json'
import type { AppConfig } from '../src/types/config'
import type { CommentPayload } from '../src/types/comment'
import type { DailyRecord } from '../src/types/records'
import { judgePress } from '../src/logic/judgment'
import { buildCommentPayloads, assertMinimalPayload, ALLOWED_PAYLOAD_KEYS } from '../src/logic/payload'
import { phraseKeyFor, fallbackText } from '../src/logic/fallback'
import { allowedNumberStrings, validateCommentText } from '../src/logic/commentCheck'
import { CommentCache } from '../src/logic/commentCache'
import { getComment, parseCommentJson, CLAUDE_MESSAGES_URL } from '../src/logic/commentClient'
import { SYSTEM_PROMPT } from '../src/logic/prompt'

const cfg = config as AppConfig
const TODAY = '2026-11-18'
const PRESS = 'P1'
const KEY = 'test-key-123'

function rec(date: string, speed: number | null, loss: number | null): DailyRecord {
  return { date, press: PRESS, speed, lossRatePercent: loss, productionCount: null }
}

const history = [rec('2026-11-01', 100, 5), rec('2026-11-02', 100, 5), rec('2026-11-03', 100, 5)]

/** Speed +10% (good), loss +220% (to be checked). */
const attentionDay = judgePress([...history, rec(TODAY, 110, 16)], PRESS, TODAY, cfg)

/** Speed on par, loss on par. */
const onParDay = judgePress([...history, rec(TODAY, 100, 5)], PRESS, TODAY, cfg)

function aiResponse(short: string, supplement = ''): Response {
  return new Response(
    JSON.stringify({
      content: [{ type: 'text', text: JSON.stringify({ short, supplement }) }],
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )
}

function mockFetch(...responses: Array<Response | Error>) {
  const fn = vi.fn()
  for (const r of responses) {
    fn.mockImplementationOnce(async () => {
      if (r instanceof Error) throw r
      return r
    })
  }
  return fn as unknown as typeof fetch & ReturnType<typeof vi.fn>
}

const speedPayload = buildCommentPayloads(attentionDay, false).find((p) => p.target === 'speed')!

describe('buildCommentPayloads (WP4.1)', () => {
  it('creates speed, loss, and overall payloads when both metrics are valid', () => {
    const payloads = buildCommentPayloads(attentionDay, true)
    expect(payloads.map((p) => p.target)).toEqual(['speed', 'loss', 'overall'])
    expect(payloads.every((p) => p.interim === true)).toBe(true)
  })

  it('skips targets whose data is under review', () => {
    const noToday = judgePress(history, PRESS, TODAY, cfg)
    expect(buildCommentPayloads(noToday, false)).toEqual([])
  })

  it('rounds figures to one decimal place', () => {
    const payload = buildCommentPayloads(attentionDay, false).find((p) => p.target === 'loss')!
    expect(payload.figures[0].differencePercent).toBe(220)
    expect(payload.figures[0].today).toBe(16)
  })

  it('sets overallJudgment only on the overall payload', () => {
    const payloads = buildCommentPayloads(attentionDay, false)
    expect(payloads.find((p) => p.target === 'overall')?.overallJudgment).toBe('attention_present')
    expect(payloads.find((p) => p.target === 'speed')?.overallJudgment).toBeUndefined()
  })
})

describe('payload whitelist (WP4.6)', () => {
  it('accepts a payload built by the builder', () => {
    for (const payload of buildCommentPayloads(attentionDay, false)) {
      expect(() => assertMinimalPayload(payload)).not.toThrow()
    }
  })

  it('rejects an extra field such as a product name', () => {
    const bad = { ...speedPayload, productName: 'X' } as unknown as CommentPayload
    expect(() => assertMinimalPayload(bad)).toThrow(/productName/)
  })

  it('rejects an extra field inside a figure', () => {
    const bad = {
      ...speedPayload,
      figures: [{ ...speedPayload.figures[0], orderNo: '123' }],
    } as unknown as CommentPayload
    expect(() => assertMinimalPayload(bad)).toThrow(/orderNo/)
  })

  it('builder output contains only whitelisted keys', () => {
    const keys = Object.keys(speedPayload)
    expect(keys.every((k) => (ALLOWED_PAYLOAD_KEYS as readonly string[]).includes(k))).toBe(true)
  })
})

describe('fallback phrases (WP4.3)', () => {
  it('maps speed good, on par, and needs attention', () => {
    const good = judgePress([...history, rec(TODAY, 110, 5)], PRESS, TODAY, cfg)
    const onPar = onParDay
    const attention = judgePress([...history, rec(TODAY, 90, 5)], PRESS, TODAY, cfg)
    expect(phraseKeyFor(buildCommentPayloads(good, false)[0])).toBe('speed_good')
    expect(phraseKeyFor(buildCommentPayloads(onPar, false)[0])).toBe('speed_on_par')
    expect(phraseKeyFor(buildCommentPayloads(attention, false)[0])).toBe('speed_needs_attention')
  })

  it('maps loss needs attention and to be checked to the same phrase', () => {
    const loss = buildCommentPayloads(attentionDay, false).find((p) => p.target === 'loss')!
    expect(phraseKeyFor(loss)).toBe('loss_needs_attention')
  })

  it('maps overall attention present', () => {
    const overall = buildCommentPayloads(attentionDay, false).find((p) => p.target === 'overall')!
    expect(phraseKeyFor(overall)).toBe('overall_attention_present')
    expect(fallbackText(overall, cfg)).toBe(cfg.fallbackPhrases.overall_attention_present)
  })

  it('returns null where the requirements define no phrase (loss on par)', () => {
    const loss = buildCommentPayloads(onParDay, false).find((p) => p.target === 'loss')!
    expect(phraseKeyFor(loss)).toBeNull()
    expect(fallbackText(loss, cfg)).toBeNull()
  })
})

describe('output validation (WP4.2, 6.3)', () => {
  it('accepts a short comment that uses only given numbers', () => {
    // The payload's difference is +10%, so "10" is an allowed number.
    expect(validateCommentText({ short: 'スピードは10%アップ', supplement: '' }, speedPayload, cfg)).toBeNull()
    expect(validateCommentText({ short: 'スピードいいよ', supplement: '' }, speedPayload, cfg)).toBeNull()
  })

  it('rejects a number that is not in the payload', () => {
    expect(validateCommentText({ short: '7割いけてる', supplement: '' }, speedPayload, cfg)).toBe(
      'new_number_in_output:7',
    )
  })

  it('rejects a comment longer than the limit', () => {
    const long = 'あ'.repeat(cfg.commentStyle.maxShortCommentCharacters + 1)
    expect(validateCommentText({ short: long, supplement: '' }, speedPayload, cfg)).toBe(
      'short_comment_too_long',
    )
  })

  it('rejects an empty short comment', () => {
    expect(validateCommentText({ short: '  ', supplement: '' }, speedPayload, cfg)).toBe(
      'empty_short_comment',
    )
  })

  it('collects allowed numbers from figures, including rounded forms', () => {
    const allowed = allowedNumberStrings(speedPayload)
    expect(allowed.has('100.0')).toBe(true)
    expect(allowed.has('10')).toBe(true)
  })
})

describe('parseCommentJson', () => {
  it('parses plain JSON', () => {
    expect(parseCommentJson('{"short":"よいね","supplement":""}')).toEqual({ short: 'よいね', supplement: '' })
  })
  it('strips a code fence', () => {
    expect(parseCommentJson('```json\n{"short":"よいね"}\n```')).toEqual({ short: 'よいね', supplement: '' })
  })
  it('throws when the short comment is missing', () => {
    expect(() => parseCommentJson('{"supplement":"x"}')).toThrow()
  })
})

describe('getComment (WP4.4, 4.5)', () => {
  const quickCfg: AppConfig = { ...cfg, api: { ...cfg.api, retryDelayMs: 0 } }

  it('uses the fallback phrase and makes no request when no key is set', async () => {
    const fetchImpl = mockFetch()
    const outcome = await getComment(speedPayload, { apiKey: '  ', model: 'm', cfg: quickCfg, fetchImpl })
    expect(outcome).toEqual({
      source: 'fallback',
      text: { short: cfg.fallbackPhrases.speed_good, supplement: '' },
      reason: 'no_api_key',
    })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('returns the AI comment on success, with the right headers and model', async () => {
    const fetchImpl = mockFetch(aiResponse('スピードは上々だよ'))
    const outcome = await getComment(speedPayload, { apiKey: KEY, model: 'claude-haiku-5-5', cfg: quickCfg, fetchImpl })

    expect(outcome).toEqual({ source: 'ai', text: { short: 'スピードは上々だよ', supplement: '' } })
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(url).toBe(CLAUDE_MESSAGES_URL)
    const headers = init.headers as Record<string, string>
    expect(headers['x-api-key']).toBe(KEY)
    const body = JSON.parse(init.body as string)
    expect(body.model).toBe('claude-haiku-5-5')
    expect(body.system).toBe(SYSTEM_PROMPT)
  })

  it('serves repeated identical payloads from the cache without a second request', async () => {
    const fetchImpl = mockFetch(aiResponse('スピードは上々だよ'))
    const cache = new CommentCache()
    const options = { apiKey: KEY, model: 'm', cfg: quickCfg, fetchImpl, cache }

    await getComment(speedPayload, options)
    const second = await getComment(speedPayload, options)

    expect(second.source).toBe('ai')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(cache.size).toBe(1)
  })

  it('retries after a failure and succeeds on a later attempt', async () => {
    const fetchImpl = mockFetch(new Error('network down'), aiResponse('スピードは上々だよ'))
    const outcome = await getComment(speedPayload, { apiKey: KEY, model: 'm', cfg: quickCfg, fetchImpl })
    expect(outcome.source).toBe('ai')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('falls back after all attempts fail, and logs each failure without the key', async () => {
    const fetchImpl = mockFetch(new Error(`fail ${KEY}`), new Error('timeout'), new Response('', { status: 500 }))
    const logs: string[] = []
    const outcome = await getComment(speedPayload, {
      apiKey: KEY,
      model: 'm',
      cfg: quickCfg,
      fetchImpl,
      onLog: (m) => logs.push(m),
    })

    expect(outcome).toEqual({
      source: 'fallback',
      text: { short: cfg.fallbackPhrases.speed_good, supplement: '' },
      reason: 'api_failed',
    })
    expect(fetchImpl).toHaveBeenCalledTimes(cfg.api.maxRetries + 1)
    expect(logs.length).toBeGreaterThanOrEqual(cfg.api.maxRetries + 1)
    expect(logs.some((m) => m.includes(KEY))).toBe(false)
  })

  it('treats invalid AI output as a failure and falls back', async () => {
    const fetchImpl = mockFetch(
      aiResponse('7割いけてる'),
      aiResponse('7割いけてる'),
      aiResponse('7割いけてる'),
    )
    const outcome = await getComment(speedPayload, { apiKey: KEY, model: 'm', cfg: quickCfg, fetchImpl })
    expect(outcome.source).toBe('fallback')
    expect(fetchImpl).toHaveBeenCalledTimes(cfg.api.maxRetries + 1)
  })

  it('refuses to send a payload with a non-whitelisted field', async () => {
    const fetchImpl = mockFetch()
    const bad = { ...speedPayload, productName: 'X' } as unknown as CommentPayload
    await expect(
      getComment(bad, { apiKey: KEY, model: 'm', cfg: quickCfg, fetchImpl }),
    ).rejects.toThrow(/productName/)
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
