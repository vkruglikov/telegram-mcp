import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
    DEFAULT_ACCOUNT,
    accountDir,
    accountFromArgs,
    isValidAccountName,
    listAccountNames,
    loginCommand,
    parseAccountName,
    sessionPath,
} from '../dist/accounts.js'

test('accepts lowercase names of 1–32 characters', () => {
    for (const name of ['main', 'marina', 'a', 'work_2', 'side-gig', 'x'.repeat(32)]) {
        assert.ok(isValidAccountName(name), name)
    }
})

test('rejects anything else', () => {
    for (const name of ['', 'Marina', 'x'.repeat(33), '../main', 'a/b', 'a b', 'марина', '.hidden']) {
        assert.ok(!isValidAccountName(name), name)
        assert.throws(() => parseAccountName(name || '!'), /Invalid account name/)
    }
})

test('a missing name means main', () => {
    assert.equal(DEFAULT_ACCOUNT, 'main')
    assert.equal(parseAccountName(undefined), 'main')
    assert.equal(parseAccountName(null), 'main')
    assert.equal(parseAccountName(''), 'main')
    assert.equal(parseAccountName('marina'), 'marina')
})

test('main keeps the data directory itself', () => {
    assert.equal(accountDir('/data', 'main'), '/data')
    assert.equal(sessionPath('/data', 'main'), join('/data', 'session.db'))
})

test('other accounts live under accounts/<name>', () => {
    assert.equal(accountDir('/data', 'marina'), join('/data', 'accounts', 'marina'))
    assert.equal(sessionPath('/data', 'marina'), join('/data', 'accounts', 'marina', 'session.db'))
})

test('path traversal is refused', () => {
    assert.throws(() => accountDir('/data', '../etc'))
    assert.throws(() => sessionPath('/data', 'a/b'))
})

test('login command names the account', () => {
    assert.equal(loginCommand('main'), 'npx telegram-mcp login')
    assert.equal(loginCommand('marina'), 'npx telegram-mcp login --account marina')
})

test('reads --account from CLI arguments', () => {
    assert.equal(accountFromArgs([]), 'main')
    assert.equal(accountFromArgs(['--account', 'marina']), 'marina')
    assert.equal(accountFromArgs(['--account=marina']), 'marina')
    assert.throws(() => accountFromArgs(['--account']))
    assert.throws(() => accountFromArgs(['--account', 'Bad Name']))
})

test('lists only accounts that have a session file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tg-accounts-'))
    try {
        assert.deepEqual(listAccountNames(dir), [])

        writeFileSync(join(dir, 'session.db'), '')
        for (const name of ['zeta', 'marina', 'empty', 'Bad']) {
            mkdirSync(join(dir, 'accounts', name), { recursive: true })
        }
        writeFileSync(join(dir, 'accounts', 'zeta', 'session.db'), '')
        writeFileSync(join(dir, 'accounts', 'marina', 'session.db'), '')
        writeFileSync(join(dir, 'accounts', 'Bad', 'session.db'), '')

        assert.deepEqual(listAccountNames(dir), ['main', 'marina', 'zeta'])
    } finally {
        rmSync(dir, { recursive: true, force: true })
    }
})
