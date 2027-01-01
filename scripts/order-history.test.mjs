import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { mergeOrders, observeOrderOwner, readOrders, saveOrder } from '../src/data/orderHistory.js'

function storage() {
  const values = new Map()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  }
}

const key = 'spy-fashions-orders'
const order = (customer_id, order_id) => ({ customer_id, order_id, customer_phone: 'private' })
const ids = owner => readOrders(owner).map(row => row.order_id)
beforeEach(() => {
  globalThis.localStorage = storage()
  globalThis.sessionStorage = storage()
})

test('legacy history requires a matching owner and stays intact', () => {
  const legacy = JSON.stringify([order('A', '1'), order('B', '2'), order(null, '3'), order(undefined, '4')])
  localStorage.setItem(key, legacy)
  assert.deepEqual(ids('A'), ['1'])
  assert.deepEqual(ids('B'), ['2'])
  for (const owner of [null, false, undefined]) assert.deepEqual(ids(owner), [])
  saveOrder('A', { ...order('A', '1'), status: 'cancelled' })
  assert.equal(readOrders('A')[0].status, 'cancelled')
  assert.deepEqual(ids('A'), ['1'])
  assert.equal(localStorage.getItem(key), legacy)
  assert.deepEqual(ids('B'), ['2'])
})

test('scoped summaries omit delivery data and reject mismatched records', () => {
  saveOrder('A', order('A', '1'))
  saveOrder('B', order('B', '2'))
  saveOrder('B', order('A', '3'))
  assert.deepEqual(ids('A'), ['1'])
  assert.deepEqual(ids('B'), ['2'])
  assert.equal(localStorage.getItem(key + ':A').includes('private'), false)
  localStorage.setItem(key + ':B', JSON.stringify([order('A', '1')]))
  assert.deepEqual(ids('B'), [])
  assert.deepEqual(mergeOrders('A', [order('B', '1'), order(null, '3')], readOrders('A')), readOrders('A'))
})

test('guest history stays in the current tab and never enters an account', () => {
  saveOrder(null, order(null, 'guest'))
  assert.deepEqual(ids(null), ['guest'])
  assert.deepEqual(ids('A'), [])
  assert.equal(localStorage.getItem(key + ':guest'), null)
  globalThis.sessionStorage = storage()
  assert.deepEqual(ids(null), [])
})

test('account switches and sign-out invalidate pending lookups and guest history', async () => {
  let change
  let owner
  const pending = new Map()
  const stop = observeOrderOwner({
    onAuthStateChange: callback => {
      change = callback
      return { data: { subscription: { unsubscribe() {} } } }
    },
    getUser: token => new Promise(resolve => pending.set(token, resolve)),
  }, value => { owner = value })
  const login = id => change('SIGNED_IN', { user: { id }, access_token: id })
  const verify = (token, id) => pending.get(token)({ data: { user: { id } } })
  saveOrder(null, order(null, 'guest'))
  saveOrder('A', order('A', '1'))
  saveOrder('B', order('B', '2'))
  login('A')
  verify('A', 'A')
  await Promise.resolve()
  assert.deepEqual(ids(owner), ['1'])
  login('B')
  assert.deepEqual(ids(owner), [])
  verify('B', 'B')
  await Promise.resolve()
  assert.deepEqual(ids(owner), ['2'])
  login('A')
  change('SIGNED_OUT', null)
  verify('A', 'A')
  await Promise.resolve()
  assert.equal(owner, null)
  assert.deepEqual(ids(owner), [])
  login('B')
  verify('B', 'A')
  await Promise.resolve()
  assert.equal(owner, false)
  assert.deepEqual(ids(owner), [])
  stop()
})
