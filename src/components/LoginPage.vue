<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { locale, setLocale, t } from '../logic/i18n'
import type { Role } from '../logic/role'
import { signIn, signOut } from '../logic/remoteAuth'

const emit = defineEmits<{ select: [role: Role] }>()

/** Step 1 picks the role; step 2 asks for the ID and password of that role. */
const pending = ref<Role | null>(null)
const loginId = ref('')
const password = ref('')
const error = ref('')
const checking = ref(false)
const showPassword = ref(false)
const capsLock = ref(false)
const idInput = ref<HTMLInputElement | null>(null)

function toggleLocale() {
  setLocale(locale.value === 'en' ? 'ja' : 'en')
}

async function pick(role: Role) {
  pending.value = role
  loginId.value = ''
  password.value = ''
  error.value = ''
  showPassword.value = false
  await nextTick()
  idInput.value?.focus()
}

function back() {
  pending.value = null
  error.value = ''
}

function checkCapsLock(event: KeyboardEvent) {
  capsLock.value = event.getModifierState('CapsLock')
}

async function submit() {
  if (!pending.value || checking.value) return
  checking.value = true
  error.value = ''
  const role = pending.value
  const result = await signIn(loginId.value, password.value)
  password.value = ''
  if (!result.ok) {
    error.value =
      result.reason === 'wrongCredentials'
        ? t('login.wrongCredentials')
        : result.reason === 'noProfile'
          ? t('login.noProfile')
          : t('login.serverError')
  } else if (result.role !== role) {
    // The account belongs to the other role: sign out again.
    await signOut()
    error.value = t('login.wrongRole')
  } else {
    emit('select', result.role)
  }
  checking.value = false
}
</script>

<template>
  <main class="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-slate-950 to-slate-900 p-4 text-slate-100">
    <div class="mb-3 flex w-full max-w-md items-center justify-between">
      <span class="text-xs font-medium uppercase tracking-wide text-slate-400">
        {{ locale === 'en' ? 'Language' : '言語' }}
      </span>
      <div class="inline-flex overflow-hidden rounded-full border border-slate-600 bg-slate-800 text-sm shadow-md" role="group" :aria-label="locale === 'en' ? 'Language' : '言語'">
        <button
          type="button"
          class="px-3 py-1 transition"
          :class="locale === 'en' ? 'bg-blue-600 font-semibold text-white' : 'text-slate-300 hover:bg-slate-700'"
          :aria-pressed="locale === 'en'"
          data-testid="lang-en"
          @click="locale !== 'en' && toggleLocale()"
        >
          English
        </button>
        <button
          type="button"
          class="px-3 py-1 transition"
          :class="locale === 'ja' ? 'bg-blue-600 font-semibold text-white' : 'text-slate-300 hover:bg-slate-700'"
          :aria-pressed="locale === 'ja'"
          data-testid="lang-ja"
          @click="locale !== 'ja' && toggleLocale()"
        >
          日本語
        </button>
      </div>
    </div>

    <section class="w-full max-w-md rounded-2xl bg-slate-800 p-8 shadow-2xl ring-1 ring-slate-700" :aria-label="t('login.title')">
      <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-900/50 text-blue-300">
        <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      </div>
      <h1 class="text-center text-xl font-bold">{{ t('app.title') }}</h1>

      <!-- Step 1: choose the role -->
      <template v-if="pending === null">
        <p class="mt-2 text-center text-sm text-slate-400">{{ t('login.choose') }}</p>

        <div class="mt-6 grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            class="rounded-xl border border-amber-700/60 bg-gradient-to-br from-amber-900/70 to-amber-800/50 px-5 py-6 text-left font-semibold text-amber-100 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg hover:border-amber-500 focus-visible:outline-amber-400"
            data-testid="login-admin"
            @click="pick('admin')"
          >
            <svg class="mb-2 h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
            <span class="block text-lg">{{ t('login.admin') }}</span>
          </button>
          <button
            type="button"
            class="rounded-xl border border-sky-700/60 bg-gradient-to-br from-sky-900/70 to-sky-800/50 px-5 py-6 text-left font-semibold text-sky-100 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg hover:border-sky-500 focus-visible:outline-sky-400"
            data-testid="login-user"
            @click="pick('user')"
          >
            <svg class="mb-2 h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
            </svg>
            <span class="block text-lg">{{ t('login.user') }}</span>
          </button>
        </div>
      </template>

      <!-- Step 2: ID and password for the chosen role -->
      <form v-else class="mt-6 space-y-4" data-testid="login-form" @submit.prevent="submit">
        <div class="rounded-lg bg-slate-900/70 px-3 py-2 text-center text-sm ring-1 ring-slate-700">
          <span class="text-slate-400">{{ t('login.signingInAs') }}</span>
          <span class="ml-1 font-semibold">{{ pending === 'admin' ? t('login.admin') : t('login.user') }}</span>
        </div>

        <label class="block text-sm font-medium text-slate-200">
          {{ t('login.idLabel') }}
          <input
            ref="idInput"
            v-model="loginId"
            type="text"
            autocomplete="username"
            autocapitalize="none"
            spellcheck="false"
            required
            class="mt-1 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-900"
            data-testid="login-id"
          />
        </label>

        <label class="block text-sm font-medium text-slate-200">
          {{ t('login.passwordLabel') }}
          <span class="mt-1 flex items-center gap-2">
            <input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="current-password"
              required
              class="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-900"
              data-testid="login-password"
              @keydown="checkCapsLock"
              @keyup="checkCapsLock"
            />
            <button
              type="button"
              class="shrink-0 rounded-lg border border-slate-600 bg-slate-700 px-3 py-2 text-sm text-slate-100 hover:bg-slate-600"
              :aria-pressed="showPassword"
              data-testid="toggle-password"
              @click="showPassword = !showPassword"
            >
              {{ showPassword ? t('login.hidePassword') : t('login.showPassword') }}
            </button>
          </span>
          <span v-if="capsLock" class="mt-1 block text-xs font-medium text-amber-300" data-testid="caps-lock">
            ⚠ {{ t('login.capsLock') }}
          </span>
        </label>

        <p v-if="error" role="alert" class="rounded-lg bg-red-950/60 px-3 py-2 text-sm font-medium text-red-300 ring-1 ring-red-800" data-testid="login-error">{{ error }}</p>

        <div class="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            class="rounded-full border border-slate-600 bg-slate-700 px-4 py-2 text-sm text-slate-100 hover:bg-slate-600"
            data-testid="login-back"
            @click="back"
          >
            ← {{ t('login.back') }}
          </button>
          <button
            type="submit"
            class="rounded-full bg-blue-600 px-6 py-2 text-sm font-semibold text-white shadow-md hover:bg-blue-500 disabled:cursor-wait disabled:opacity-60"
            :disabled="checking"
            data-testid="login-submit"
          >
            {{ checking ? t('login.checking') : t('login.signIn') }}
          </button>
        </div>
      </form>
    </section>
  </main>
</template>
