#!/usr/bin/env node
/**
 * Pre-synthesizes offline MP3 narration clips for all published lesson explainer segments
 * using Fish Audio's TTS API (default: free developer model `s3-pro-free`, voice `Adrian`).
 *
 * Usage:
 *   FISH_API_KEY=... node scripts/generate-audio.mjs [--force] [--only b4-s1,d2-s1]
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { ALL_LESSONS } from '../src/data/lessons.ts'

const root = path.resolve(import.meta.dirname, '..')
const audioDir = path.join(root, 'public', 'audio')
const manifestPath = path.join(audioDir, 'manifest.json')

const API_URL = 'https://api.fish.audio/v1/tts'
const MODEL = process.env.FISH_MODEL || 's3-pro-free'
const VOICE_ID = process.env.FISH_VOICE_ID || 'bf322df2096a46f18c579d0baa36f41d'
const VOICE_NAME = process.env.FISH_VOICE_NAME || 'Adrian'
const VOICE_AUTHOR = process.env.FISH_VOICE_AUTHOR || 'Fish Official'
const SPEED = Number(process.env.FISH_SPEED || '1.1')
const BITRATE_KBPS = 64
const SAMPLE_RATE = 44100
const CONCURRENCY = 2

const args = process.argv.slice(2)
const force = args.includes('--force')
const onlyIdx = args.indexOf('--only')
const onlySet =
  onlyIdx >= 0 && args[onlyIdx + 1]
    ? new Set(args[onlyIdx + 1].split(',').map((s) => s.trim()).filter(Boolean))
    : null

/**
 * Computes exact MP3 duration in seconds by walking MPEG Layer III frame headers.
 * Falls back to CBR bitrate estimate if frames cannot be parsed.
 */
function measureMp3DurationSec(buf, fallbackBitrateKbps = BITRATE_KBPS) {
  let offset = 0
  // Skip optional ID3v2 tag
  if (buf.length >= 10 && buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    const size =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f)
    offset = 10 + size
  }

  const bitratesMpeg1L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
  const bitratesMpeg2L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
  const sampleRates = {
    3: [44100, 48000, 32000], // MPEG 1
    2: [22050, 24000, 16000], // MPEG 2
    0: [11025, 12000, 8000], // MPEG 2.5
  }

  let totalSec = 0
  let frames = 0
  while (offset + 4 <= buf.length) {
    if (buf[offset] !== 0xff || (buf[offset + 1] & 0xe0) !== 0xe0) {
      offset += 1
      continue
    }
    const ver = (buf[offset + 1] >> 3) & 0x03
    const layer = (buf[offset + 1] >> 1) & 0x03
    const brIdx = (buf[offset + 2] >> 4) & 0x0f
    const srIdx = (buf[offset + 2] >> 2) & 0x03
    const pad = (buf[offset + 2] >> 1) & 0x01
    if (ver === 1 || layer !== 1 || brIdx === 0 || brIdx === 15 || srIdx === 3) {
      offset += 1
      continue
    }
    const br = (ver === 3 ? bitratesMpeg1L3[brIdx] : bitratesMpeg2L3[brIdx]) * 1000
    const sr = sampleRates[ver][srIdx]
    const samplesPerFrame = ver === 3 ? 1152 : 576
    const frameLen = Math.floor(((samplesPerFrame / 8) * br) / sr) + pad
    if (frameLen < 24 || offset + frameLen > buf.length) {
      break
    }
    totalSec += samplesPerFrame / sr
    frames += 1
    offset += frameLen
  }

  if (frames === 0 || totalSec <= 0) {
    return Math.round(((buf.length * 8) / (fallbackBitrateKbps * 1000)) * 100) / 100
  }
  return Math.round(totalSec * 100) / 100
}

function hashCaption(text) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ text, MODEL, VOICE_ID, SPEED, BITRATE_KBPS, SAMPLE_RATE }))
    .digest('hex')
    .slice(0, 16)
}

async function synthesizeClip(apiKey, text) {
  const maxAttempts = 4
  let lastErr = null
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          model: MODEL,
        },
        body: JSON.stringify({
          text,
          reference_id: VOICE_ID,
          format: 'mp3',
          mp3_bitrate: BITRATE_KBPS,
          sample_rate: SAMPLE_RATE,
          latency: 'normal',
          normalize: true,
          language: 'zh-CN',
          temperature: 0.55,
          top_p: 0.7,
          prosody: {
            speed: SPEED,
            volume: 0,
            normalize_loudness: true,
          },
        }),
      })
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer())
        if (buf.length < 512) {
          throw new Error(`Response audio unexpectedly small (${buf.length} bytes)`)
        }
        return buf
      }
      const bodyText = await res.text().catch(() => '')
      lastErr = new Error(`HTTP ${res.status}: ${bodyText.slice(0, 240)}`)
      if (res.status === 401 || res.status === 402 || res.status === 403 || res.status === 400) {
        throw lastErr
      }
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err))
      if (/HTTP 40[0123]/.test(lastErr.message)) throw lastErr
    }
    if (attempt < maxAttempts) {
      const delayMs = 800 * Math.pow(2, attempt - 1)
      await new Promise((r) => setTimeout(r, delayMs))
    }
  }
  throw lastErr ?? new Error('Unknown Fish Audio synthesis error')
}

async function main() {
  const apiKey = process.env.FISH_API_KEY
  if (!apiKey) {
    console.error('Missing FISH_API_KEY environment variable.')
    process.exit(1)
  }

  let existingClips = {}
  if (fs.existsSync(manifestPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
      if (prev && prev.clips && typeof prev.clips === 'object') {
        existingClips = prev.clips
      }
    } catch {
      existingClips = {}
    }
  }

  const tasks = []
  for (const lesson of ALL_LESSONS) {
    for (const seg of lesson.explainer.segments) {
      tasks.push({ lessonId: lesson.id, seg })
    }
  }

  const nextClips = { ...existingClips }
  const toGenerate = []

  for (const task of tasks) {
    const { lessonId, seg } = task
    const relUrl = `./audio/${lessonId}/${seg.id}.mp3`
    const filePath = path.join(audioDir, lessonId, `${seg.id}.mp3`)
    const captionHash = hashCaption(seg.caption)
    const prev = existingClips[seg.id]
    const explicitlyRequested = onlySet ? onlySet.has(seg.id) : false
    const skipByOnly = onlySet && !explicitlyRequested

    if (
      skipByOnly ||
      (!force &&
        !explicitlyRequested &&
        prev &&
        prev.captionHash === captionHash &&
        prev.url === relUrl &&
        fs.existsSync(filePath))
    ) {
      continue
    }
    toGenerate.push({ ...task, relUrl, filePath, captionHash })
  }

  console.log(
    `Fish Audio TTS (${MODEL} / ${VOICE_NAME} ${VOICE_ID}, speed=${SPEED}): ${toGenerate.length} to synthesize, ${tasks.length - toGenerate.length} cached.`,
  )

  let cursor = 0
  let completed = 0
  async function worker() {
    while (cursor < toGenerate.length) {
      const job = toGenerate[cursor]
      cursor += 1
      const t0 = Date.now()
      const buf = await synthesizeClip(apiKey, job.seg.caption)
      fs.mkdirSync(path.dirname(job.filePath), { recursive: true })
      fs.writeFileSync(job.filePath, buf)
      const durationSec = measureMp3DurationSec(buf, BITRATE_KBPS)
      const sha256 = crypto.createHash('sha256').update(buf).digest('hex')
      nextClips[job.seg.id] = {
        lessonId: job.lessonId,
        segmentId: job.seg.id,
        url: job.relUrl,
        bytes: buf.length,
        durationSec,
        sha256,
        captionHash: job.captionHash,
      }
      completed += 1
      console.log(
        `  [${completed}/${toGenerate.length}] ${job.lessonId}/${job.seg.id} -> ${(buf.length / 1024).toFixed(1)} KB, ${durationSec.toFixed(2)}s (${Date.now() - t0}ms)`,
      )
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(1, toGenerate.length)) }, () => worker()))

  // Keep only active segment entries, sorted deterministically
  const activeIds = new Set(tasks.map((t) => t.seg.id))
  const sortedClips = {}
  let totalBytes = 0
  let totalSec = 0
  for (const id of Object.keys(nextClips).sort()) {
    if (!activeIds.has(id)) continue
    sortedClips[id] = nextClips[id]
    totalBytes += nextClips[id].bytes
    totalSec += nextClips[id].durationSec
  }

  fs.mkdirSync(audioDir, { recursive: true })
  const manifest = {
    schemaVersion: 1,
    provider: 'Fish Audio',
    model: MODEL,
    voiceName: VOICE_NAME,
    voiceAuthor: VOICE_AUTHOR,
    voiceId: VOICE_ID,
    format: 'mp3',
    bitrateKbps: BITRATE_KBPS,
    sampleRate: SAMPLE_RATE,
    speed: SPEED,
    generatedAt: new Date().toISOString(),
    clipCount: Object.keys(sortedClips).length,
    totalBytes,
    totalDurationSec: Math.round(totalSec * 100) / 100,
    clips: sortedClips,
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf-8')
  console.log(
    `Done: ${manifest.clipCount} clips, ${(totalBytes / 1024).toFixed(1)} KB total, ${manifest.totalDurationSec.toFixed(1)}s -> public/audio/manifest.json`,
  )
}

main().catch((err) => {
  console.error('Audio generation failed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
