import { describe, expect, it, vi } from 'vitest'
import { isKnownModel, MODEL_OPTIONS, modelNote } from '../src/logic/models'
import {
  clearStoredSettings,
  loadStoredSettings,
  modeLabel,
  saveStoredSettings,
  type KeyValueStorage,
} from '../src/logic/settingsStore'
import { testConnection } from '../src/logic/connectionTest'
import config from '../public/config.json'

const KEY = 'sk-test-SECRET-123'

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

describe('models (WP5.2)', () => {
  it('offers the four models from the requirements', () => {
    expect(MODEL_OPTIONS.map((m) => m.id)).toEqual([
      'claude-haiku-5-5',
      'claude-sonnet-5-5',
      'claude-opus-5-5',
      'claude-fable-5-2',
    ])
  })

  it('has a note for each model and recognises the config default', () => {
    for (const option of MODEL_OPTIONS) {
      expect(modelNote(option.id).length).toBeGreaterThan(0)
    }
    expect(isKnownModel(config.api.defaultModel)).toBe(true)
  })
})

describe('remembered settings (WP5.3)', () => {
  it('saves and loads the key and model', () => {
    const storage = memoryStorage()
    saveStoredSettings({ apiKey: KEY, model: 'claude-sonnet-5-5', remember: true }, storage)
    expect(loadStoredSettings(storage)).toEqual({ apiKey: KEY, model: 'claude-sonnet-5-5', remember: true })
  })

  it('clears stored settings', () => {
    const storage = memoryStorage()
    saveStoredSettings({ apiKey: KEY, model: 'm', remember: true }, storage)
    clearStoredSettings(storage)
    expect(loadStoredSettings(storage)).toBeNull()
  })

  it('returns null for corrupt data instead of throwing', () => {
    const storage = memoryStorage()
    storage.setItem('press-comment-poc.api-settings', '{not json')
    expect(loadStoredSettings(storage)).toBeNull()
  })

  it('does not throw when storage is blocked', () => {
    const blocked: KeyValueStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    }
    expect(() => saveStoredSettings({ apiKey: KEY, model: 'm', remember: true }, blocked)).not.toThrow()
    expect(loadStoredSettings(blocked)).toBeNull()
    expect(() => clearStoredSettings(blocked)).not.toThrow()
  })

  it('never writes the key to the config file', () => {
    expect(JSON.stringify(config)).not.toContain('sk-')
  })
})

describe('mode label (WP5.5)', () => {
  it('shows fixed phrases when there is no key', () => {
    expect(modeLabel({ apiKey: '  ', model: 'claude-haiku-5-5' })).toBe('Fixed phrases (no key)')
  })

  it('shows AI comments with the model when a key is set, without the key', () => {
    const label = modeLabel({ apiKey: KEY, model: 'claude-haiku-5-5' })
    expect(label).toBe('AI comments on (claude-haiku-5-5)')
    expect(label).not.toContain(KEY)
  })
})

describe('testConnection (WP5.6)', () => {
  function response(status: number, body = '{}') {
    return new Response(body, { status, headers: { 'content-type': 'application/json' } })
  }

  it('asks the user to enter a key when it is empty, without any request', async () => {
    const fetchImpl = vi.fn()
    const result = await testConnection('  ', 'm', fetchImpl as unknown as typeof fetch)
    expect(result.ok).toBe(false)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reports success on HTTP 200', async () => {
    const fetchImpl = vi.fn(async () => response(200))
    const result = await testConnection(KEY, 'claude-haiku-5-5', fetchImpl as unknown as typeof fetch)
    expect(result.ok).toBe(true)
  })

  it('reports a rejected key on 401, without echoing the key', async () => {
    const fetchImpl = vi.fn(async () => response(401))
    const result = await testConnection(KEY, 'm', fetchImpl as unknown as typeof fetch)
    expect(result.ok).toBe(false)
    expect(result.message).toMatch(/401/)
    expect(result.message).not.toContain(KEY)
  })

  it('reports network failures without the key', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error(`failed with ${KEY}`)
    })
    const result = await testConnection(KEY, 'm', fetchImpl as unknown as typeof fetch)
    expect(result.ok).toBe(false)
    expect(result.message).not.toContain(KEY)
  })

  it('sends one minimal request with the model and a small token limit', async () => {
    const fetchImpl = vi.fn(async () => response(200))
    await testConnection(KEY, 'claude-opus-5-5', fetchImpl as unknown as typeof fetch)
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1]
    const body = JSON.parse(init.body as string)
    expect(body.model).toBe('claude-opus-5-5')
    expect(body.max_tokens).toBe(5)
    expect(body.messages).toHaveLength(1)
  })
})
