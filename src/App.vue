<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  isFolderWatchSupported,
  listFiles,
  pickFolder,
  type DirHandleLike,
} from './logic/folderWatch'
import { chooseFolderFiles, type ParseCache } from './logic/folderFiles'
import type { AppConfig } from './types/config'
import defaultConfig from '../public/config.json'
import { buildDashboard, type DashboardView } from './logic/dashboard'
import { CommentCache } from './logic/commentCache'
import { latestDate, mergeRecords, type ImportResult } from './logic/importFile'
import { t, locale, localeTag, setLocale } from './logic/i18n'
import { entryFromView, type HistoryEntry, type SavedExtras } from './logic/historyStore'
import type { DailyRecord } from './types/records'
import { viewFromEntry } from './logic/entryView'
import { currentUserId, signOut } from './logic/remoteAuth'
import { loadEntries, saveEntry } from './logic/remoteHistory'
import { clearStoredSettings, type ApiSettings } from './logic/settingsStore'
import ComparisonTable from './components/ComparisonTable.vue'
import SummaryPanel from './components/SummaryPanel.vue'
import HistoryPanel from './components/HistoryPanel.vue'
import SettingsForm from './components/SettingsForm.vue'
import { isStale, loadResults } from './logic/resultsFile'
import { clearConfigOverride, loadConfigOverride, saveConfigOverride } from './logic/configStore'
import LoginPage from './components/LoginPage.vue'
import { readRole, saveRole, type Role } from './logic/role'

/** Sidebar pages. */
type View = 'dashboard' | 'history' | 'settings' | 'about'

/** Admins see every page. Users see only the dashboard (today's saved summary). */
const views = computed<{ id: View; label: string }[]>(() => [
  { id: 'dashboard', label: t('nav.dashboard') },
  ...(isAdmin.value ? [{ id: 'history' as View, label: t('nav.history') }] : []),
  ...(isAdmin.value ? [{ id: 'settings' as View, label: t('nav.settings') }] : []),
  ...(isAdmin.value ? [{ id: 'about' as View, label: t('nav.about') }] : []),
])

const activeView = ref<View>('dashboard')

/** Login: who is using the page. Null means the login screen is shown. No ID or password yet. */
const role = ref<Role | null>(readRole())
const isAdmin = computed(() => role.value === 'admin')

function chooseRole(next: Role) {
  role.value = next
  saveRole(next)
  activeView.value = 'dashboard'
  if (next === 'user') {
    void reloadHistory()
    startUserPolling()
  }
}

function logout() {
  stopWatching()
  stopUserPolling()
  role.value = null
  saveRole(null)
  activeView.value = 'dashboard'
  void signOut()
}

function navClass(id: View): string {
  const base = 'whitespace-nowrap rounded-lg border px-3 py-2 text-left text-sm transition hover:bg-amber-50'
  return activeView.value === id
    ? `${base} border-amber-300 bg-gradient-to-br from-amber-50 to-amber-200 font-semibold text-amber-950 shadow-sm`
    : `${base} border-transparent text-gray-700`
}

/**
 * Default settings. The offline build has them built in, because browsers block
 * reading config.json when the page is opened from disk.
 */
async function fetchDefaultConfig(): Promise<AppConfig> {
  if (import.meta.env.MODE === 'offline') {
    return JSON.parse(JSON.stringify(defaultConfig)) as AppConfig
  }
  const response = await fetch(`${import.meta.env.BASE_URL}config.json`)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return (await response.json()) as AppConfig
}

/** WP8: saves settings in this browser and applies them now. */
function onSettingsSave(next: AppConfig) {
  cfg.value = next
  saveConfigOverride(next)
}

/** WP8: removes the saved override and reloads config.json. */
async function onSettingsReset() {
  clearConfigOverride()
  try {
    cfg.value = await fetchDefaultConfig()
    configError.value = null
  } catch (error) {
    configError.value = t('app.configError', { error: String(error) })
  }
}

const cfg = ref<AppConfig | null>(null)
const configError = ref<string | null>(null)

/** API key and model (WP5). The key is kept in memory only. */
const settings = ref<ApiSettings>({ apiKey: '', model: 'claude-haiku-5-5', remember: false })

/** One cache for the session (WP4.4). */
const commentCache = new CommentCache()

const monthly = ref<ImportResult | null>(null)
/** Monthly goals (予算) per press, from the monthly sheet. Admin only, until they are saved with the results. */
const goals = computed(() => monthly.value?.goals ?? [])

/** What is saved with each result: the goals and monthly values from the monthly file. */
function savedExtras(): SavedExtras {
  return { goals: goals.value, series: monthly.value?.records ?? [] }
}

/** The latest saved result, as goals and monthly values, for the user page (no monthly file there). */
const savedLatest = computed(() => history.value[0]?.presses ?? [])
const shownGoals = computed(() =>
  isAdmin.value
    ? goals.value
    : savedLatest.value.map((p) => ({ press: p.press, speed: p.goalSpeed ?? null, loss: p.goalLoss ?? null })),
)
const shownSeries = computed<DailyRecord[]>(() =>
  isAdmin.value
    ? (monthly.value?.records ?? [])
    : savedLatest.value.flatMap((p) =>
        (p.monthSeries ?? []).map((r) => ({
          date: r.date,
          press: p.press,
          speed: r.speed,
          lossRatePercent: r.loss,
          productionCount: null,
          operatingMinutes: null,
        })),
      ),
)
const today = ref<ImportResult | null>(null)

/** True after "Analyze" has run on the current files. */
const analyzed = ref(false)
const view = ref<DashboardView | null>(null)

/** Task 4.1: results written by the Mint import (results.json). Used when the file is next to the page. */
const resultsView = ref<DashboardView | null>(null)
const shownView = computed<DashboardView | null>(() => {
  // Users see today's saved comparison, the same screen as the admin's results.
  if (!isAdmin.value) return userView.value
  return resultsView.value ?? (analyzed.value ? view.value : null)
})
let resultsTimer: number | undefined

/** Current time, refreshed with each check, so the stale warning updates by itself. */
const nowMs = ref(Date.now())
const maxAgeHours = computed(() => cfg.value?.freshness?.maxAgeHours ?? 26)
const resultsStale = computed(() => {
  const iso = resultsView.value?.updatedAtIso
  return iso ? isStale(iso, nowMs.value, maxAgeHours.value) : false
})

let lastSavedUpdate = ''

async function refreshResults(): Promise<void> {
  nowMs.value = Date.now()
  const latest = await loadResults('results.json')
  if (!latest) return
  resultsView.value = latest
  // Save each new update to History once per update time (admins only).
  if (latest.updatedAtIso && latest.updatedAtIso !== lastSavedUpdate) {
    lastSavedUpdate = latest.updatedAtIso
    await saveToHistory(entryFromView(latest, new Date().toISOString(), savedExtras()))
  }
}

/** Saved analyses, newest first (WP7). Stored in the Supabase database. */
const history = ref<HistoryEntry[]>([])
const historyError = ref('')

async function reloadHistory(): Promise<void> {
  try {
    history.value = await loadEntries()
    historyError.value = ''
  } catch (error) {
    historyError.value = t('history.loadError', { error: String(error) })
  }
}


/** Rebuilds the comparison screen from one saved entry (the same boxes the admin sees). */
/** The user page shows the newest saved result, whatever its date. History is sorted newest first. */
const userView = computed<DashboardView | null>(() => {
  const entry = history.value[0]
  return entry ? viewFromEntry(entry) : null
})

/** Users see new saved results without reloading: the database is checked every 10 seconds. */
let userHistoryTimer: number | undefined
function startUserPolling(): void {
  stopUserPolling()
  if (role.value !== 'user') return
  userHistoryTimer = window.setInterval(reloadHistory, 10_000)
}
function stopUserPolling(): void {
  if (userHistoryTimer !== undefined) window.clearInterval(userHistoryTimer)
  userHistoryTimer = undefined
}

/** Admins save each analysis to the database; the database rejects writes from other roles. */
async function saveToHistory(entry: HistoryEntry): Promise<void> {
  if (!isAdmin.value) return
  const userId = await currentUserId()
  if (!userId) {
    historyError.value = t('history.saveError', { error: t('login.sessionEnded') })
    return
  }
  const error = await saveEntry(entry, userId)
  if (error) historyError.value = t('history.saveError', { error })
  else await reloadHistory()
}
const canAnalyze = computed(
  // Only the monthly file is required. If today's file is empty, the monthly file supplies today's data.
  () => cfg.value !== null && monthly.value !== null && monthly.value.records.length > 0,
)

/** Today's date as YYYY-MM-DD, local time. Used only when today's file has no rows. */
function todayIso(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Mapping and date used when reading files (WP2). */
function parseOptions() {
  return {
    // Presses with enabled: false in config.json are not read or shown.
    pressMapping: (cfg.value?.pressMapping ?? []).filter((m) => m.enabled !== false),
    // null: the daily rows take the date the daily file was saved, so any date works.
    dailyDate: null,
  }
}

/** WP2.5: all monthly files loaded so far, with their modified times. */

/** WP6.7: folder watching. One folder for monthly results, one for daily results. */
const monthlyDir = ref<DirHandleLike | null>(null)
const dailyDir = ref<DirHandleLike | null>(null)
const watchMessage = ref('')
const folderCache: ParseCache = new Map()
let lastPick = ''
let watchTimer: number | undefined
// Files last picked in the browser fallback (no live watching), one list per folder.
let fallbackMonthly: File[] = []
let fallbackDaily: File[] = []
const monthlyInputRef = ref<HTMLInputElement | null>(null)
const dailyInputRef = ref<HTMLInputElement | null>(null)

/** True once both folders have been chosen (live or in the fallback). */
function bothFoldersChosen(): boolean {
  return (
    (monthlyDir.value !== null && dailyDir.value !== null) ||
    (fallbackMonthly.length > 0 && fallbackDaily.length > 0)
  )
}

/** Shows the analysis only after both folders are chosen and the monthly file is readable. */
async function analyzeIfReady() {
  if (bothFoldersChosen() && canAnalyze.value) await analyze()
}

/** Uses the monthly file from the monthly folder and today's file from the daily folder. */
async function applyFiles(monthlyList: File[], dailyList: File[], force: boolean) {
  if (!cfg.value) return
  const opts = parseOptions()
  const monthlyPick = (await chooseFolderFiles(monthlyList, opts, folderCache)).monthly
  const dailyPick = (await chooseFolderFiles(dailyList, opts, folderCache)).daily

  monthly.value = monthlyPick?.result ?? null
  today.value = dailyPick?.result ?? null

  // Analyze again only when the chosen files changed, unless forced (a fresh folder choice).
  const key = [
    monthlyPick?.file.name,
    monthlyPick?.file.lastModified,
    dailyPick?.file.name,
    dailyPick?.file.lastModified,
  ].join('|')
  if (force || key !== lastPick) {
    lastPick = key
    await analyzeIfReady()
  }

  if (!bothFoldersChosen()) {
    watchMessage.value = t('folder.chooseBoth')
    return
  }

  const parts = [
    monthlyPick ? t('folder.monthlyFile', { name: monthlyPick.file.name }) : t('folder.noMonthlyInFolder'),
    dailyPick ? t('folder.todayFile', { name: dailyPick.file.name }) : t('folder.noTodayInFolder'),
  ]
  const problem = monthly.value && monthly.value.records.length === 0 ? ` ${t('folder.noReadableRows')}` : ''
  watchMessage.value = `${t('folder.using', { parts: parts.join('; ') })}${problem} ${t('folder.checkedAt', { time: new Date().toLocaleTimeString(localeTag()) })}`
}

async function readFolder(dir: DirHandleLike | null): Promise<File[]> {
  return dir ? listFiles(dir) : []
}

async function checkFolders() {
  if (!monthlyDir.value && !dailyDir.value) return
  const [monthlyList, dailyList] = await Promise.all([readFolder(monthlyDir.value), readFolder(dailyDir.value)])
  await applyFiles(monthlyList, dailyList, false)
}

/** Button click: live watching where supported, otherwise a one-time folder load. */
function onChooseClick(kind: 'monthly' | 'daily') {
  if (isFolderWatchSupported()) {
    void chooseLive(kind)
  } else {
    ;(kind === 'monthly' ? monthlyInputRef : dailyInputRef).value?.click()
  }
}

async function chooseLive(kind: 'monthly' | 'daily') {
  let dir: DirHandleLike | null
  try {
    dir = await pickFolder()
  } catch (error) {
    const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    watchMessage.value = t('folder.pickerFailed', { reason })
    return
  }
  if (!dir) {
    watchMessage.value = t('folder.noneChosen')
    return
  }
  if (kind === 'monthly') monthlyDir.value = dir
  else dailyDir.value = dir

  // Watching starts only when both folders are chosen.
  if (!monthlyDir.value || !dailyDir.value) {
    watchMessage.value = kind === 'monthly' ? t('folder.chooseDaily') : t('folder.chooseMonthly')
    return
  }
  lastPick = ''
  await checkFolders()
  if (watchTimer === undefined) {
    const seconds = cfg.value?.watch.intervalSeconds ?? 10
    watchTimer = window.setInterval(checkFolders, seconds * 1000)
  }
}

/** Fallback: uses the files of a folder the user picked. Works in every browser. */
async function onFolderPicked(kind: 'monthly' | 'daily', event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (files.length === 0) return
  const folder = files[0].webkitRelativePath.split('/')[0] || 'folder'
  if (kind === 'monthly') fallbackMonthly = files
  else fallbackDaily = files
  await applyFiles(fallbackMonthly, fallbackDaily, true)
  watchMessage.value = `${t('folder.fromFolder', { kind: t(kind === 'monthly' ? 'folder.kindMonthly' : 'folder.kindDaily'), folder })} ${watchMessage.value} ${t('folder.cannotWatch')}`
}

function stopWatching() {
  monthlyDir.value = null
  dailyDir.value = null
  fallbackMonthly = []
  fallbackDaily = []
  watchMessage.value = ''
  if (watchTimer !== undefined) window.clearInterval(watchTimer)
  watchTimer = undefined
  lastPick = ''
}

onUnmounted(() => {
  stopWatching()
  stopUserPolling()
  if (resultsTimer !== undefined) window.clearInterval(resultsTimer)
})

let analysisId = 0

async function analyze() {
  if (!cfg.value || !monthly.value) return

  const id = ++analysisId
  // With no separate today file, the monthly file supplies the latest day as today's data.
  const todayRecords = today.value ? today.value.records : monthly.value.records
  const date = latestDate(todayRecords) ?? todayIso()
  const records = mergeRecords(monthly.value.records, todayRecords)

  const result = await buildDashboard(records, date, cfg.value, {
    // The average uses the monthly sheet, which includes the report date.
    monthlyRecords: monthly.value.records,
    // A today file with no rows is treated as a closure day.
    closureDay: todayRecords.length === 0,
    interim: false,
    // Claude is called only when comments.useAi is true in config.json (off for the PoC).
    apiKey: cfg.value.comments?.useAi ? settings.value.apiKey : '',
    model: settings.value.model,
    cache: commentCache,
  })
  // A newer analysis has started; drop this result.
  if (id !== analysisId) return
  view.value = result
  await saveToHistory(entryFromView(result, new Date().toISOString(), savedExtras()))
  analyzed.value = true
}

onMounted(async () => {
  // The login lasts for this tab only. Without a session, show the login screen again.
  if (role.value && !(await currentUserId())) {
    role.value = null
    saveRole(null)
  }
  await refreshResults()
  if (resultsView.value) {
    const seconds = cfg.value?.watch.intervalSeconds ?? 10
    resultsTimer = window.setInterval(refreshResults, seconds * 1000)
  }
  try {
    // A saved override from this browser takes priority over config.json.
    cfg.value = loadConfigOverride() ?? (await fetchDefaultConfig())
  } catch (error) {
    configError.value = t('app.configError', { error: String(error) })
  }

  await reloadHistory()
  startUserPolling()

  // The key is never kept: clear any copy saved by the removed "remember" option.
  clearStoredSettings()
  settings.value = {
    apiKey: '',
    model: cfg.value?.api.defaultModel ?? '',
    remember: false,
  }
})
</script>

<template>
  <!-- Login: choose Admin or User (no ID or password yet) -->
  <LoginPage v-if="role === null" @select="chooseRole" />

  <div v-else class="min-h-screen bg-slate-950 text-gray-800 md:flex">
    <!-- Left sidebar: top row on narrow screens. Admin only; users see the comparison alone. -->
    <aside v-if="isAdmin" class="border-b border-gray-200 bg-white md:min-h-screen md:w-[200px] md:shrink-0 md:border-b-0 md:border-r">
      <nav aria-label="Main" class="flex gap-1 overflow-x-auto p-2 md:flex-col md:p-4">
        <button
          v-for="item in views"
          :key="item.id"
          type="button"
          :class="navClass(item.id)"
          :aria-current="activeView === item.id ? 'page' : undefined"
          @click="activeView = item.id"
        >
          {{ item.label }}
        </button>
      </nav>
    </aside>

    <div class="min-w-0 flex-1">
      <header class="bg-white shadow-sm">
        <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div class="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            <h1 class="whitespace-nowrap text-xl font-bold">{{ t('app.title') }}</h1>
          </div>
          <div class="flex flex-wrap items-center gap-4 text-sm">
                    <!-- Log out: back to the login screen -->
                  <button
                    type="button"
                    class="rounded-full border border-gray-300 bg-white px-3 py-1 text-sm hover:bg-gray-50"
                    data-testid="logout"
                    @click="logout"
                  >
                    {{ t('login.logout') }}
                  </button>
                    <!-- Language switch: shows the other language -->
                  <button
                    type="button"
                    class="rounded-full border border-gray-300 bg-white px-3 py-1 text-sm hover:bg-gray-50"
                    :aria-label="locale === 'en' ? 'Switch to Japanese' : 'Switch to English'"
                    @click="setLocale(locale === 'en' ? 'ja' : 'en')"
                  >
                    {{ locale === 'en' ? t('app.toJapanese') : t('app.toEnglish') }}
                  </button>
          </div>
        </div>
      </header>

      <main class="mx-auto max-w-7xl space-y-4 p-4">
        <p v-if="configError" class="rounded bg-red-100 p-3 text-red-800">{{ configError }}</p>

        <!-- Dashboard: uploads, analysis, results -->
        <!-- User page: today's saved comparison, refreshed from the database -->
        <p v-if="!isAdmin && historyError" role="alert" class="rounded bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{{ historyError }}</p>
        <p v-if="!isAdmin && !shownView" class="rounded-xl bg-white p-6 text-center text-gray-700 shadow-sm" data-testid="user-no-today">{{ t('user.noToday') }}</p>

        <template v-if="activeView === 'dashboard'">
          <!-- WP6.7: choose the monthly and daily results folders (not used when results.json is shown) -->
          <div v-if="!resultsView && isAdmin" class="flex flex-wrap items-center gap-3 text-sm">
            <button
              type="button"
              class="group flex items-center gap-3 rounded-xl border border-amber-300 bg-gradient-to-br from-amber-50 to-amber-200 px-5 py-3 text-left font-semibold text-amber-950 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-amber-600"
              aria-describedby="watch-status"
              @click="onChooseClick('monthly')"
            >
              <svg class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
              <span>
                <span class="block text-sm">{{ t('folder.monthlyTitle') }}</span>
                <span class="block text-xs font-normal text-amber-800">{{ t('folder.monthlySub') }}</span>
              </span>
            </button>
            <button
              type="button"
              class="group flex items-center gap-3 rounded-xl border border-amber-300 bg-gradient-to-br from-amber-50 to-amber-200 px-5 py-3 text-left font-semibold text-amber-950 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-amber-600"
              aria-describedby="watch-status"
              @click="onChooseClick('daily')"
            >
              <svg class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
              <span>
                <span class="block text-sm">{{ t('folder.dailyTitle') }}</span>
                <span class="block text-xs font-normal text-amber-800">{{ t('folder.dailySub') }}</span>
              </span>
            </button>
            <button
              v-if="monthlyDir || dailyDir"
              type="button"
              class="rounded-full border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100"
              @click="stopWatching"
            >
              {{ t('folder.stop') }}
            </button>

            <p class="w-full text-xs text-gray-500">
              {{ t('folder.hint') }}
            </p>

            <!-- Fallback folder choice for browsers without folder watching -->
            <input
              ref="monthlyInputRef"
              type="file"
              multiple
              webkitdirectory
              class="hidden"
              aria-hidden="true"
              tabindex="-1"
              @change="onFolderPicked('monthly', $event)"
            />
            <input
              ref="dailyInputRef"
              type="file"
              multiple
              webkitdirectory
              class="hidden"
              aria-hidden="true"
              tabindex="-1"
              @change="onFolderPicked('daily', $event)"
            />
            <span id="watch-status" role="status" aria-live="polite" class="w-full rounded-lg bg-gray-50 px-3 py-2 text-gray-600 ring-1 ring-gray-200">{{ watchMessage }}</span>
          </div>

          <!-- Task 4.2: time of the last update from results.json -->
          <p
            v-if="resultsView"
            class="rounded-lg bg-gray-50 px-3 py-2 text-sm font-medium text-gray-700 ring-1 ring-gray-200"
            data-testid="last-update"
          >
            {{ t('results.updated', { date: resultsView.date, time: resultsView.updatedAt }) }}
          </p>
          <!-- Task 4.3: warning when the data is older than expected -->
          <p
            v-if="resultsView && resultsStale"
            class="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white"
            role="alert"
            data-testid="stale-warning"
          >
            {{ t('results.stale', { hours: maxAgeHours }) }}
          </p>

          <template v-if="shownView">
            <SummaryPanel v-if="shownView.status !== 'no_data_today'" :view="shownView" :goals="shownGoals" :series="shownSeries" />

            <p
              v-if="shownView.status === 'no_data_today'"
              class="rounded-xl bg-white p-6 text-center text-lg text-gray-700 shadow-sm"
            >
              {{ t('main.noData') }}
            </p>

            <p
              v-else-if="shownView.status === 'waiting'"
              class="rounded-xl bg-white p-4 text-center text-gray-700 shadow-sm"
            >
              {{ t('main.waiting') }}
            </p>

            <ComparisonTable v-if="shownView.status !== 'no_data_today'" :view="shownView" :goals="shownGoals" :series="shownSeries" />
          </template>
        </template>

        <!-- History -->
        <p v-if="historyError && activeView === 'history'" role="alert" class="rounded bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{{ historyError }}</p>
        <HistoryPanel v-if="activeView === 'history'" :entries="history" />

        <!-- Settings -->
        <SettingsForm
          v-if="activeView === 'settings' && cfg"
          :config="cfg"
          @save="onSettingsSave"
          @reset="onSettingsReset"
        />

        <!-- About -->
        <section v-if="activeView === 'about'" class="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-200" :aria-label="t('about.title')">
          <h2 class="text-lg font-bold">{{ t('about.title') }}</h2>
          <dl class="mt-3 grid gap-3 text-sm sm:grid-cols-[160px_1fr]">
            <dt class="font-medium text-gray-700">{{ t('about.whatLabel') }}</dt>
            <dd>{{ t('about.whatText') }}</dd>
            <dt class="font-medium text-gray-700">{{ t('about.versionLabel') }}</dt>
            <dd>{{ t('about.versionText') }}</dd>
            <dt class="font-medium text-gray-700">{{ t('about.dataLabel') }}</dt>
            <dd>{{ t('about.dataText') }}</dd>
            <dt class="font-medium text-gray-700">{{ t('about.commentsLabel') }}</dt>
            <dd>{{ t('about.commentsText') }}</dd>
          </dl>
        </section>
      </main>
    </div>
  </div>
</template>
