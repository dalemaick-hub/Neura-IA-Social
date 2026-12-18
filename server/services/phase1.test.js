import test from 'node:test'
import assert from 'node:assert/strict'
import { computeSceneDuration, parseFfmpegDuration, ttsProviderChain } from './voiceover.js'
import { parseFfmpegInfo, parseVolumeDetect } from './qualityCheck.js'
import { nextDailyRun, parseDailyTime, dateKeyInTimeZone } from './autopilot.js'
import { pickOllamaModel } from './scriptGenerator.js'

test('computeSceneDuration: manda la voz si dura más que el guion', () => {
  assert.equal(computeSceneDuration(4, 5.2), 5.55)
  assert.equal(computeSceneDuration(4, 2), 4)
  assert.equal(computeSceneDuration(4, 0), 4)
  assert.equal(computeSceneDuration(1, 0), 2.5)
  assert.equal(computeSceneDuration(4, 30), 12)
})

test('ttsProviderChain: Edge gratis por defecto, off sin voz', () => {
  assert.deepEqual(ttsProviderChain('edge'), ['edge'])
  assert.deepEqual(ttsProviderChain('openai'), ['openai', 'edge'])
  assert.deepEqual(ttsProviderChain('off'), [])
  assert.deepEqual(ttsProviderChain('inventado'), ['edge'])
})

test('parseo de ffmpeg -i y volumedetect', () => {
  const info = parseFfmpegInfo([
    '  Duration: 00:00:21.40, start: 0.000000, bitrate: 2500 kb/s',
    '  Stream #0:0(und): Video: h264, yuv420p, 1080x1920, 30 fps',
    '  Stream #0:1(und): Audio: aac, 44100 Hz, stereo',
  ].join('\n'))
  assert.equal(info.durationSeconds, 21.4)
  assert.equal(info.width, 1080)
  assert.equal(info.height, 1920)
  assert.equal(info.hasAudio, true)
  assert.equal(parseFfmpegDuration('Duration: 00:01:02.50'), 62.5)

  const volume = parseVolumeDetect('mean_volume: -23.4 dB\nmax_volume: -3.1 dB')
  assert.equal(volume.meanVolumeDb, -23.4)
  assert.equal(volume.maxVolumeDb, -3.1)
  assert.equal(parseVolumeDetect('mean_volume: -inf dB').meanVolumeDb, -Infinity)
})

test('nextDailyRun: antes de la hora, catch-up y ya corrido hoy', () => {
  const base = { dailyTime: '07:00', timeZone: 'Europe/Madrid' }
  // 18 dic 2026, 05:00 Madrid (04:00 UTC): aún no toca.
  const before = nextDailyRun({ ...base, now: new Date('2026-12-18T04:00:00Z'), lastDailyRunDate: null })
  assert.equal(before.catchUp, false)
  assert.equal(before.runAt.toISOString(), '2026-12-18T06:00:00.000Z')
  assert.equal(before.dateKey, '2026-12-18')

  // 10:00 Madrid y hoy no corrió: catch-up inmediato.
  const missed = nextDailyRun({ ...base, now: new Date('2026-12-18T09:00:00Z'), lastDailyRunDate: '2026-12-17' })
  assert.equal(missed.catchUp, true)
  assert.equal(missed.dateKey, '2026-12-18')

  // Hoy ya corrió: mañana 07:00 Madrid.
  const done = nextDailyRun({ ...base, now: new Date('2026-12-18T09:00:00Z'), lastDailyRunDate: '2026-12-18' })
  assert.equal(done.catchUp, false)
  assert.equal(done.runAt.toISOString(), '2026-12-19T06:00:00.000Z')
  assert.equal(done.dateKey, '2026-12-19')
})

test('nextDailyRun respeta el horario de verano (DST)', () => {
  // Julio: Madrid es UTC+2, las 07:00 son las 05:00 UTC.
  const summer = nextDailyRun({
    dailyTime: '07:00',
    timeZone: 'Europe/Madrid',
    now: new Date('2026-07-10T02:00:00Z'),
    lastDailyRunDate: null,
  })
  assert.equal(summer.runAt.toISOString(), '2026-07-10T05:00:00.000Z')
  assert.equal(dateKeyInTimeZone(new Date('2026-07-10T22:30:00Z'), 'Europe/Madrid'), '2026-07-11')
  assert.equal(parseDailyTime('7:00'), null)
  assert.deepEqual(parseDailyTime('07:00'), { hour: 7, minute: 0, label: '07:00' })
})

test('pickOllamaModel: respeta el fijado y evita embeddings/visión', () => {
  const models = [
    { name: 'nomic-embed-text:latest', details: { family: 'nomic-bert' } },
    { name: 'llava:7b', details: { family: 'llama', parameter_size: '7B' } },
    { name: 'llama3.1:8b', details: { family: 'llama', parameter_size: '8B' } },
    { name: 'qwen2.5:7b-instruct', details: { family: 'qwen2', parameter_size: '7B' } },
    { name: 'mistral:latest', details: { family: 'llama', parameter_size: '7B' } },
  ]
  assert.equal(pickOllamaModel(models, 'llama3.1'), 'llama3.1:8b')
  assert.equal(pickOllamaModel(models, 'no-instalado'), 'qwen2.5:7b-instruct')
  assert.equal(pickOllamaModel(models, ''), 'qwen2.5:7b-instruct')
  assert.equal(pickOllamaModel([{ name: 'nomic-embed-text:latest' }], ''), null)
  assert.equal(pickOllamaModel([], ''), null)
})
