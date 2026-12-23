import test from 'node:test'
import assert from 'node:assert/strict'
import { registerAccount, registrationMessage } from '../lib/supabase/register-account.ts'

const input = { email: 'test@example.invalid', password: 'test-only-password', name: 'Test', role: 'customer' }

function mockRegistration({ createError, profileError, profileRole = 'customer', missingProfile = false, storeError, sessionError, noSession = false } = {}) {
  const calls = []
  const admin = {
    auth: { admin: { async createUser(payload) {
      calls.push(['create', payload])
      return createError ? { data: null, error: createError } : { data: { user: { id: 'test-id', email: input.email } }, error: null }
    } } },
    from(table) {
      return {
        select() { return {
          eq() { return {
            async maybeSingle() {
              calls.push(['read', table])
              if (table === 'profiles') return { data: missingProfile ? null : { role: profileRole }, error: profileError ?? null }
              return { data: null, error: null }
            },
          } },
        } },
        insert(payload) {
          calls.push(['insert', table, payload])
          return { select() { return { async single() {
            return table === 'profiles' ? { data: { role: payload.role }, error: null } : { data: storeError ? null : { id: 'store', status: 'pending' }, error: storeError ?? null }
          } } } }
        },
      }
    },
  }
  const session = async () => ({ auth: {
    async signInWithPassword() {
      calls.push(['sign-in'])
      return { error: sessionError ?? null, data: { user: { id: 'test-id' }, session: noSession || sessionError ? null : { access_token: 'test-token' } } }
    },
    async signOut() { calls.push(['sign-out']) },
  } })
  return { admin, session, calls }
}

test('customer registration succeeds only once profile and session are confirmed', async () => {
  const { admin, session, calls } = mockRegistration({ missingProfile: true })
  assert.deepEqual(await registerAccount(admin, session, input), { ok: true, userId: 'test-id' })
  assert.equal(calls[0][1].app_metadata.nova_role, 'customer')
  assert.equal(calls[2][2].role, 'customer')
  assert.equal(calls.at(-1)[0], 'sign-in')
  assert.equal(calls.some(c => c[1] === 'stores'), false)
})

test('Auth database failure returns a safe error code, without attempting login', async () => {
  const { admin, session, calls } = mockRegistration({ createError: { code: 'unexpected_failure', status: 500, message: 'private database details' } })
  const result = await registerAccount(admin, session, input)
  assert.deepEqual(result, { ok: false, stage: 'create_user', code: 'unexpected_failure', status: 500, accountCreated: false })
  assert.doesNotMatch(registrationMessage(result), /private database details/)
  assert.equal(calls.length, 1)
})

test('weak passwords and rate limits receive useful error messages', async () => {
  for (const [error, expected] of [[{ code: 'weak_password', status: 422 }, /stronger password/], [{ code: 'over_request_rate_limit', status: 429 }, /Too many/]]) {
    const { admin, session } = mockRegistration({ createError: error })
    assert.match(registrationMessage(await registerAccount(admin, session, input)), expected)
  }
})

test('a failed profile read does not create a second profile or a session', async () => {
  const { admin, session, calls } = mockRegistration({ profileError: { code: '42501' } })
  const result = await registerAccount(admin, session, input)
  assert.equal(result.stage, 'profile')
  assert.equal(result.accountCreated, true)
  assert.equal(calls.some(c => c[0] === 'insert' || c[0] === 'sign-in'), false)
})

test('a role mismatch never creates a session', async () => {
  const { admin, session, calls } = mockRegistration({ profileRole: 'platform_admin' })
  const result = await registerAccount(admin, session, input)
  assert.equal(result.code, 'profile_role_mismatch')
  assert.equal(calls.some(c => c[0] === 'sign-in'), false)
})

test('seller registration creates a pending store before sign-in', async () => {
  const { admin, session, calls } = mockRegistration({ profileRole: 'seller' })
  assert.equal((await registerAccount(admin, session, { ...input, role: 'seller' })).ok, true)
  const store = calls.find(c => c[0] === 'insert' && c[1] === 'stores')
  assert.equal(store[2].status, 'pending')
  assert.equal(calls.at(-1)[0], 'sign-in')
})

test('a seller store creation failure is surfaced instead of claiming success', async () => {
  const { admin, session, calls } = mockRegistration({ profileRole: 'seller', storeError: { code: '23505' } })
  const result = await registerAccount(admin, session, { ...input, role: 'seller' })
  assert.equal(result.stage, 'store')
  assert.equal(calls.some(c => c[0] === 'sign-in'), false)
})

test('a missing or failed session cannot report successful registration', async () => {
  for (const options of [{ noSession: true }, { sessionError: { code: 'invalid_credentials' } }]) {
    const { admin, session } = mockRegistration(options)
    const result = await registerAccount(admin, session, input)
    assert.equal(result.ok, false)
    assert.equal(result.stage, 'sign_in')
    assert.match(registrationMessage(result), /account was created/)
  }
})
