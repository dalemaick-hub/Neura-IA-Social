import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import ffmpeg from 'fluent-ffmpeg'
import { MUSIC_DIR, tts, projectImagesDir, projectReelPath, projectDir } from '../config.js'

const require = createRequire(import.meta.url)
const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg')
ffmpeg.setFfmpegPath(ffmpegInstaller.path)

const WIDTH = 1080
const HEIGHT = 1920
const FPS = 30

const FONT_CANDIDATES = [
  'C:/Windows/Fonts/arialbd.ttf',
  'C:/Windows/Fonts/arial.ttf',
  'C:/Windows/Fonts/seguisb.ttf',
]

function resolveFont() {
  for (const candidate of FONT_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate
  }
  return 'Sans'
}

// El subtítulo va a un archivo y drawtext lo lee con textfile=, así los
// caracteres ':', '%' o '\\' del texto (típicos en texto de LLM) no se
// interpretan como separadores del filtro y no cortan el subtítulo.
function sanitizeSubtitle(text) {
  return String(text || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Escapa una ruta para usarla dentro de un filtro de ffmpeg.
function escapeFilterPath(filePath) {
  return String(filePath)
    .replace(/\\/g, '/')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
}

function wrapSubtitle(text, maxChars = 24, maxLines = 2) {
  const words = sanitizeSubtitle(text).split(/\s+/).filter(Boolean)
  const lines = []
  let current = ''
  for (const word of words) {
    if ((`${current} ${word}`).trim().length > maxChars && current) {
      lines.push(current.trim())
      current = word
    } else {
      current = `${current} ${word}`.trim()
    }
  }
  if (current) lines.push(current.trim())
  return lines.slice(0, maxLines)
}

function drawtextFilters(lines, font, projectId, sceneNumber) {
  const blocking = [
    'expansion=none',
    'fontcolor=white',
    'fontsize=54',
    'box=1',
    'boxcolor=black@0.45',
    'boxborderw=22',
    'x=(w-text_w)/2',
  ].join(':')

  // Distribuye verticalmente en la zona segura (60%–80% de la altura).
  const yStart = lines.length > 1 ? 0.64 : 0.7
  const step = 0.08

  return lines.map((line, index) => {
    const y = (yStart + index * step).toFixed(2)
    const textPath = path.join(projectDir(projectId), `subtitle_${sceneNumber}_${index}.txt`)
    fs.writeFileSync(textPath, line, 'utf8')
    return `drawtext=fontfile='${escapeFilterPath(font)}':textfile='${escapeFilterPath(textPath)}':${blocking}:y=h*${y}`
  })
}

// Ojo: fluent-ffmpeg .save() ya arranca el proceso; si además se llama
// .run() aquí, dos ffmpeg escriben el mismo archivo a la vez y el MP4
// sale corrupto. Por eso los comandos usan .output() y se arrancan una
// sola vez, aquí.
function ffmpegRun(command) {
  return new Promise((resolve, reject) => {
    command
      .on('error', err => reject(new Error(err.message)))
      .on('end', () => resolve())
      .run()
  })
}

function renderScene({ projectId, scene, font }) {
  const imagePath = path.join(projectImagesDir(projectId), `scene_${scene.sceneNumber}.png`)
  if (!fs.existsSync(imagePath)) {
    return Promise.reject(new Error(`No existe la imagen de la escena ${scene.sceneNumber}`))
  }

  const frames = Math.round(Number(scene.durationSeconds) * FPS)
  const step = (0.14 / frames).toFixed(5)
  const lines = wrapSubtitle(scene.subtitleText)

  const graph = [
    `scale=${WIDTH * 2}:${HEIGHT * 2}:force_original_aspect_ratio=increase`,
    `crop=${WIDTH * 2}:${HEIGHT * 2}`,
    `zoompan=z='min(zoom+${step},1.15)':d=${frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${WIDTH}x${HEIGHT}:fps=${FPS}`,
    ...drawtextFilters(lines, font, projectId, scene.sceneNumber),
  ].join(',')

  const segmentPath = path.join(projectDir(projectId), `segment_${scene.sceneNumber}.mp4`)

  const command = ffmpeg()
    .input(imagePath)
    .inputOptions('-loop', '1', '-framerate', String(FPS))
    .outputOptions('-vf', graph)
    .outputOptions('-t', String(scene.durationSeconds))
    .outputOptions('-c:v', 'libx264')
    .outputOptions('-preset', 'veryfast')
    .outputOptions('-crf', '20')
    .outputOptions('-pix_fmt', 'yuv420p')
    .outputOptions('-r', String(FPS))
    .outputOptions('-video_track_timescale', '30000')
    .output(segmentPath)

  return ffmpegRun(command).then(() => segmentPath)
}

function concatSegments(projectId, segmentPaths) {
  const listPath = path.join(projectDir(projectId), 'segments.txt')
  const content = segmentPaths
    .map(p => `file '${String(p).replace(/\\/g, '/')}'`)
    .join('\n')
  fs.writeFileSync(listPath, content, 'utf8')

  const joinedPath = path.join(projectDir(projectId), 'joined.mp4')
  const command = ffmpeg()
    .input(listPath)
    .inputOptions('-f', 'concat', '-safe', '0')
    .outputOptions('-c', 'copy')
    .output(joinedPath)

  return ffmpegRun(command).then(() => joinedPath)
}

function firstMusicFile() {
  if (!fs.existsSync(MUSIC_DIR)) return null
  const file = fs.readdirSync(MUSIC_DIR).find(name => /\.(mp3|m4a|wav|aac)$/i.test(name))
  return file ? path.join(MUSIC_DIR, file) : null
}

// Mezcla final: voz de cada escena colocada al inicio de su plano
// (adelay según la duración acumulada) + música bajita debajo con
// fade-out. Sin voz: música sola. Sin música ni voz: silencio (Instagram
// exige pista de audio). La música sale de assets/music (primer archivo);
// no se descarga nada con copyright.
function muxAudio({ projectId, joinedPath, totalDuration, scenes, voiceTracks }) {
  const outputPath = projectReelPath(projectId)
  const musicPath = firstMusicFile()
  const tracks = (voiceTracks || []).filter(track => track?.file && fs.existsSync(track.file))
  const command = ffmpeg().input(joinedPath)

  // Inicio de cada escena según las duraciones ya ajustadas a la voz.
  const sceneStarts = new Map()
  let cursor = 0
  for (const scene of scenes) {
    sceneStarts.set(scene.sceneNumber, cursor)
    cursor += Number(scene.durationSeconds || 0)
  }

  const filters = []
  tracks.forEach((track, index) => {
    command.input(track.file)
    const delayMs = Math.round((sceneStarts.get(track.sceneNumber) || 0) * 1000)
    filters.push(`[${index + 1}:a]aresample=44100,adelay=${delayMs}|${delayMs},apad[voice${index}]`)
  })

  let musicInputIndex = null
  if (musicPath) {
    musicInputIndex = tracks.length + 1
    command.input(musicPath).inputOptions('-stream_loop', '-1')
  }

  const fadeStart = Math.max(0, totalDuration - 1.5).toFixed(2)
  const musicVolume = tracks.length > 0 ? tts.musicVolume : Math.max(tts.musicVolume, 0.2)

  if (tracks.length > 0) {
    const voiceLabels = tracks.map((_, index) => `[voice${index}]`).join('')
    // El ffmpeg de @ffmpeg-installer es antiguo y amix no tiene
    // normalize=0: divide entre el nº de entradas, así que se compensa
    // con volume=N (las voces no se solapan, van una tras otra).
    filters.push(
      `${voiceLabels}amix=inputs=${tracks.length},volume=${tracks.length},atrim=0:${totalDuration.toFixed(2)}[voice]`
    )
    if (musicPath) {
      filters.push(
        `[${musicInputIndex}:a]aresample=44100,volume=${musicVolume},afade=t=out:st=${fadeStart}:d=1.5,atrim=0:${totalDuration.toFixed(2)}[music]`
      )
      filters.push('[voice][music]amix=inputs=2,volume=2[aout]')
    } else {
      filters.push('[voice]anull[aout]')
    }
  } else if (musicPath) {
    filters.push(
      `[${musicInputIndex}:a]aresample=44100,volume=${musicVolume},afade=t=out:st=${fadeStart}:d=1.5,atrim=0:${totalDuration.toFixed(2)}[aout]`
    )
  } else {
    command.input('anullsrc=channel_layout=stereo:sample_rate=44100').inputOptions('-f', 'lavfi')
    filters.push('[1:a]anull[aout]')
  }

  command
    .outputOptions('-filter_complex', filters.join(';'))
    .outputOptions('-map', '0:v:0')
    .outputOptions('-map', '[aout]')
    .outputOptions('-c:v', 'copy')
    .outputOptions('-c:a', 'aac')
    .outputOptions('-b:a', '128k')
    .outputOptions('-ar', '44100')
    .outputOptions('-t', totalDuration.toFixed(2))
    .outputOptions('-movflags', '+faststart')
    .outputOptions('-y')
    .output(outputPath)

  return ffmpegRun(command).then(() => ({
    outputPath,
    musicFile: musicPath ? path.basename(musicPath) : null,
    musicVolume: musicPath ? musicVolume : null,
    voiceTrackCount: tracks.length,
  }))
}

export async function renderReel({ projectId, scenes, voiceTracks = [], onProgress }) {
  if (!Array.isArray(scenes) || scenes.length === 0) {
    throw new Error('No hay escenas para renderizar')
  }
  emit(onProgress, { stage: 'render', message: 'Preparando renderizado…' })

  const font = resolveFont()
  const segmentPaths = []

  for (let i = 0; i < scenes.length; i += 1) {
    emit(onProgress, {
      stage: 'render',
      message: `Renderizando escena ${i + 1}/${scenes.length}…`,
      progress: Math.round(((i + 1) / scenes.length) * 80),
    })
    segmentPaths.push(await renderScene({ projectId, scene: scenes[i], font }))
  }

  emit(onProgress, { stage: 'render', message: 'Uniendo escenas…', progress: 85 })
  const joinedPath = await concatSegments(projectId, segmentPaths)

  const totalDuration = scenes.reduce((sum, s) => sum + Number(s.durationSeconds || 0), 0)
  emit(onProgress, { stage: 'render', message: 'Añadiendo pista de audio…', progress: 95 })

  try {
    const muxed = await muxAudio({ projectId, joinedPath, totalDuration, scenes, voiceTracks })
    emit(onProgress, { stage: 'render', message: 'Reel listo.', progress: 100 })
    return { ...muxed, durationSeconds: totalDuration }
  } finally {
    // Limpieza de temporales: segmentos, joined, lista y subtítulos.
    const dir = projectDir(projectId)
    const temporaries = [
      ...segmentPaths,
      joinedPath,
      path.join(dir, 'segments.txt'),
      ...fs.readdirSync(dir)
        .filter(name => /^subtitle_\d+_\d+\.txt$/.test(name))
        .map(name => path.join(dir, name)),
    ]
    for (const file of temporaries) {
      try { fs.rmSync(file, { force: true }) } catch { /* ya no existe */ }
    }
  }
}

function emit(callback, payload) {
  if (typeof callback === 'function') callback(payload)
}

export { FPS, WIDTH, HEIGHT }
