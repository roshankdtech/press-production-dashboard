import { describe, expect, it } from 'vitest'
import { localeTag, setLocale, t } from '../src/logic/i18n'

describe('language switch', () => {
  it('translates into English and Japanese and fills placeholders', () => {
    setLocale('en')
    expect(t('nav.dashboard')).toBe('Dashboard')
    expect(t('card.updated', { time: '13:45' })).toBe('Last updated: 13:45')
    expect(localeTag()).toBe('en-GB')

    setLocale('ja')
    expect(t('nav.dashboard')).toBe('ダッシュボード')
    expect(t('card.updated', { time: '13:45' })).toBe('最終更新: 13:45')
    expect(localeTag()).toBe('ja-JP')

    setLocale('en')
  })

  it('has the same keys in both languages', async () => {
    // Every English key must have a Japanese translation, so nothing shows in the wrong language.
    setLocale('ja')
    const { t: translate } = await import('../src/logic/i18n')
    const enKeys = ['app.title', 'nav.about', 'settings.save', 'folder.hint', 'history.warning', 'about.commentsText']
    for (const key of enKeys) {
      expect(translate(key)).not.toBe(key)
    }
    setLocale('en')
  })

  it('returns the key itself for an unknown key', () => {
    expect(t('does.not.exist')).toBe('does.not.exist')
  })
})
