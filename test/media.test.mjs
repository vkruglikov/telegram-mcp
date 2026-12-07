import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sendKind } from '../dist/media.js'

test('photos and videos are picked by extension', () => {
    assert.equal(sendKind('/a/cover.JPG'), 'photo')
    assert.equal(sendKind('/a/pic.webp'), 'photo')
    assert.equal(sendKind('/a/demo.mp4'), 'video')
    assert.equal(sendKind('/a/clip.MOV'), 'video')
})

test('anything else goes as a document', () => {
    assert.equal(sendKind('/a/report.pdf'), 'document')
    assert.equal(sendKind('/a/archive.zip'), 'document')
    assert.equal(sendKind('/a/noext'), 'document')
})

test('an explicit kind always wins', () => {
    assert.equal(sendKind('/a/cover.jpg', 'document'), 'document')
    assert.equal(sendKind('/a/demo.mp4', 'document'), 'document')
    assert.equal(sendKind('/a/demo.mp4', 'auto'), 'video')
})
