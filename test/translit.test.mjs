import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nameMatcher, toLatin } from '../dist/translit.js'

const matches = (query, name) => nameMatcher(query)(name)

test('finds a Latin contact by its Cyrillic name', () => {
    assert.ok(matches('Вадим', 'Vadim'))
    assert.ok(matches('вадим', 'Vadim Petrov'))
    assert.ok(matches('Оксанка', 'Oksanka 🥰'))
})

test('finds a Cyrillic contact by its Latin name', () => {
    assert.ok(matches('Vadim', 'Вадим'))
    assert.ok(matches('sasha', 'Саша Иванова'))
})

test('accepts the common spellings of ambiguous letters', () => {
    assert.ok(matches('Михаил', 'Mikhail'))
    assert.ok(matches('Михаил', 'Mihail'))
    assert.ok(matches('Юлия', 'Yuliya'))
    assert.ok(matches('Юлия', 'Juliya'))
    assert.ok(matches('Жанна', 'Zhanna'))
    assert.ok(matches('Жанна', 'Janna'))
    assert.ok(matches('Щербаков', 'Shcherbakov'))
})

test('ignores case and accents', () => {
    assert.ok(matches('rene', 'René'))
    assert.ok(matches('ОКСАНА', 'oksana'))
})

test('still matches within the same script', () => {
    assert.ok(matches('Оксан', 'Оксанка 🥰'))
    assert.ok(matches('oks', 'Oksana'))
})

test('does not match unrelated names', () => {
    assert.ok(!matches('Вадим', 'Oksana'))
    assert.ok(!matches('Петр', 'Vadim'))
    assert.ok(!matches('zzz', 'Вадим'))
})

test('an empty query matches nothing', () => {
    assert.ok(!matches('', 'Vadim'))
    assert.ok(!matches('   ', 'Vadim'))
})

test('regex metacharacters in a query are literal', () => {
    assert.doesNotThrow(() => nameMatcher('Вадим (.*)')('Vadim'))
    assert.ok(!matches('Вадим.*', 'Vadim'))
})

test('toLatin folds a whole name', () => {
    assert.equal(toLatin('Щербаков'), 'scherbakov')
    assert.equal(toLatin('Ёжик'), 'ezhik')
})
