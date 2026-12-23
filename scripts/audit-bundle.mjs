import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const distDir = path.join(root, 'dist')

if (!fs.existsSync(distDir)) {
  console.error('dist/ does not exist. Run npm run build first.')
  process.exit(1)
}

const FORBIDDEN_EXTENSIONS = new Set(['.mp4', '.mov', '.mkv', '.avi', '.webm', '.pdf'])
const FORBIDDEN_TEXT_PATTERNS = [
  { name: 'embedded JPEG data URI', re: /data:image\/jpeg;base64,/i },
  { name: 'macOS iCloud path', re: /Library\/Mobile Documents|com~apple~CloudDocs/i },
  { name: 'macOS Downloads relative path', re: /\.\.\/\.\.\/\.\.\/|\/Users\/[^/\s]+\/Downloads/i },
  { name: 'local file URI', re: /file:\/\/\//i },
  { name: 'local video/PDF picker prompt', re: /选择本机视频|选择本机持有的/ },
]

const errors = []
const files = []

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full)
    else files.push(full)
  }
}

walk(distDir)

for (const file of files) {
  const rel = path.relative(distDir, file)
  const ext = path.extname(file).toLowerCase()
  if (FORBIDDEN_EXTENSIONS.has(ext)) {
    errors.push(`Forbidden media/document file inside dist/: ${rel}`)
    continue
  }
  if (['.js', '.css', '.html', '.json', '.webmanifest', '.svg'].includes(ext)) {
    const text = fs.readFileSync(file, 'utf-8')
    for (const pat of FORBIDDEN_TEXT_PATTERNS) {
      if (pat.re.test(text)) {
        errors.push(`Forbidden pattern (${pat.name}) in dist/${rel}`)
      }
    }
  }
}

const LESSON_IDS = [
  'A1', 'A2', 'A3', 'A4',
  'B1', 'B2', 'B3', 'B4',
  'C1', 'C2', 'C3', 'C4', 'C5',
  'D1', 'D2', 'D3', 'D4', 'D5',
  'E1', 'E2', 'E3', 'E4', 'E5', 'E6',
]

const required = [
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'shell-manifest.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'lessons/catalog.json',
  ...LESSON_IDS.map((id) => `lessons/${id}.json`),
]

for (const rel of required) {
  if (!fs.existsSync(path.join(distDir, rel))) {
    errors.push(`Missing required PWA asset in dist/: ${rel}`)
  }
}

// Verify shell-manifest.json does NOT silently precache individual lesson packs or audio clips
const shellManifestPath = path.join(distDir, 'shell-manifest.json')
if (fs.existsSync(shellManifestPath)) {
  const sm = JSON.parse(fs.readFileSync(shellManifestPath, 'utf-8'))
  const urls = (sm.assets || []).map((a) => a.url)
  for (const u of urls) {
    if (/lessons\/[A-Z]\d\.json$/.test(u)) {
      errors.push(`shell-manifest.json must not precache individual lesson pack: ${u}`)
    }
    if (/\/audio\/|^audio\/|^\.\/audio\//.test(u)) {
      errors.push(`shell-manifest.json must not precache per-lesson audio: ${u}`)
    }
  }
  if (!urls.some((u) => /\.js$/.test(u))) {
    errors.push('shell-manifest.json missing main JS bundle')
  }
  if (!urls.some((u) => /\.css$/.test(u))) {
    errors.push('shell-manifest.json missing main CSS bundle')
  }
}

// Verify all declared lesson narration MP3 files (96 clips across 24 lessons) are shipped in dist/
const audioManifestPath = path.join(distDir, 'audio', 'manifest.json')
if (!fs.existsSync(audioManifestPath)) {
  errors.push('Missing audio/manifest.json in dist/')
} else {
  const am = JSON.parse(fs.readFileSync(audioManifestPath, 'utf-8'))
  const clips = Object.values(am.clips || {})
  if (clips.length !== 96) {
    errors.push(`Expected 96 narration audio clips in audio/manifest.json, found ${clips.length}`)
  }
  for (const clip of clips) {
    const rel = String(clip.url || '').replace(/^\.\//, '')
    const full = path.join(distDir, rel)
    if (!fs.existsSync(full) || fs.statSync(full).size < 512) {
      errors.push(`Missing or empty narration audio clip in dist/: ${rel}`)
    }
  }
}

if (errors.length > 0) {
  console.error('Bundle audit FAILED:')
  for (const e of errors) console.error('  -', e)
  process.exit(1)
}

console.log(`Bundle audit PASSED (${files.length} files checked, zero personal/copyrighted media leaked).`)
