import { randomUUID } from 'node:crypto'
import { PUBLIC_BASE_URL } from './config.js'
import { saveProject, getProject, updateProject } from './store.js'
import { publishProgress } from './progress.js'
import { generateScript } from './services/scriptGenerator.js'
import { generateImagesForScenes, regenerateSingleImage } from './services/imageGenerator.js'
import { renderReel } from './services/videoRenderer.js'
import { approveAndPublish } from './services/instagramPublisher.js'

function reelUrlFor(id) {
  return `${PUBLIC_BASE_URL}/output/${id}/reel_final.mp4`
}

// Cola FIFO: máximo 1 generación/render a la vez. Renderizar varios
// FFmpeg en paralelo tumba el servicio (sobre todo en Render free).
const generationQueue = []
let generationRunning = false

function enqueueGeneration(job, projectId) {
  generationQueue.push({ job, projectId })
  const position = generationQueue.length // 1 = siguiente en ejecutarse
  if (generationRunning || position > 1) {
    updateProject(projectId, { status: 'ENCOLADO' })
    publishProgress(projectId, {
      stage: 'queued',
      message: `En cola de generación (posición ${position})…`,
      progress: 1,
      status: 'ENCOLADO',
    })
  }
  pumpQueue()
}

async function pumpQueue() {
  if (generationRunning) return
  const next = generationQueue.shift()
  if (!next) return
  generationRunning = true
  try {
    await next.job()
  } catch {
    // runGeneration/runRegeneration ya registran el error en el proyecto.
  } finally {
    generationRunning = false
    pumpQueue()
  }
}

export function createProjectShell({ topic, style, source = 'manual' }) {
  const now = new Date().toISOString()
  const project = {
    id: randomUUID(),
    topic,
    style,
    source,
    status: 'ENCOLADO',
    generatedBy: null,
    llmError: null,
    title: '',
    hook: '',
    scenes: [],
    images: [],
    instagramCaption: '',
    reelPath: null,
    reelUrl: null,
    durationSeconds: 0,
    instagramId: null,
    permalink: null,
    publicUrl: null,
    storageProvider: null,
    publishMode: null,
    publishMessage: null,
    error: null,
    createdAt: now,
    updatedAt: now,
  }
  saveProject(project)
  return project
}

export async function runGeneration(project) {
  const id = project.id
  try {
    updateProject(id, { status: 'GENERANDO', error: null })
    publishProgress(id, { stage: 'script', message: '1/3 · Creando guion y copy…', progress: 5 })
    const script = await generateScript({ topic: project.topic, style: project.style })
    updateProject(id, {
      title: script.title,
      hook: script.hook,
      scenes: script.scenes,
      instagramCaption: script.instagramCaption,
      generatedBy: script.generatedBy,
      llmError: script.llmError || null,
    })
    if (script.generatedBy === 'fallback') {
      publishProgress(id, {
        stage: 'script',
        message: 'Aviso: el LLM falló y el guion salió de la plantilla de respaldo.',
        progress: 15,
      })
    }

    publishProgress(id, { stage: 'images', message: '2/3 · Generando imágenes 9:16…', progress: 30 })
    const images = await generateImagesForScenes({
      projectId: id,
      scenes: script.scenes,
      onProgress: (current, total) =>
        publishProgress(id, {
          stage: 'images',
          message: `2/3 · Imagen ${current}/${total}…`,
          progress: 30 + Math.round((current / total) * 40),
        }),
    })
    updateProject(id, { images })

    publishProgress(id, { stage: 'render', message: '3/3 · Renderizando Reel MP4…', progress: 72 })
    const { outputPath, durationSeconds } = await renderReel({
      projectId: id,
      scenes: script.scenes,
      onProgress: p =>
        publishProgress(id, {
          stage: 'render',
          message: `3/3 · ${p.message}`,
          progress: 72 + Math.round((p.progress || 0) * 0.28),
        }),
    })

    const updated = updateProject(id, {
      status: 'PENDIENTE_APROBACION',
      reelPath: outputPath,
      reelUrl: reelUrlFor(id),
      durationSeconds,
      error: null,
    })
    publishProgress(id, { stage: 'done', message: 'Reel listo para revisar ✅', progress: 100, status: updated.status })
    return updated
  } catch (err) {
    const updated = updateProject(id, { status: 'ERROR', error: err.message })
    publishProgress(id, { stage: 'error', message: `Error: ${err.message}`, progress: 100, status: 'ERROR' })
    return updated
  }
}

export function startGeneration({ topic, style, source = 'manual' }) {
  const project = createProjectShell({ topic, style, source })
  enqueueGeneration(() => runGeneration(project), project.id)
  return getProject(project.id) || project
}

async function runRegeneration({ project, sceneNumber, customPrompt }) {
  const id = project.id
  try {
    updateProject(id, { status: 'GENERANDO', error: null })
    publishProgress(id, { stage: 'images', message: `Regenerando escena ${sceneNumber}…`, progress: 20 })
    const image = await regenerateSingleImage({ projectId: id, sceneNumber, customPrompt })
    const images = (project.images || []).map(item =>
      item.sceneNumber === sceneNumber ? { ...item, ...image } : item
    )
    updateProject(id, { images })

    publishProgress(id, { stage: 'render', message: 'Re-renderizando Reel…', progress: 60 })
    const { outputPath, durationSeconds } = await renderReel({
      projectId: id,
      scenes: project.scenes,
      onProgress: p => publishProgress(id, { stage: 'render', message: p.message, progress: 60 + Math.round((p.progress || 0) * 0.4) }),
    })

    const updated = updateProject(id, {
      status: 'PENDIENTE_APROBACION',
      reelPath: outputPath,
      reelUrl: reelUrlFor(id),
      durationSeconds,
      error: null,
    })
    publishProgress(id, { stage: 'done', message: 'Reel actualizado ✅', progress: 100, status: updated.status })
    return updated
  } catch (err) {
    const updated = updateProject(id, { status: 'ERROR', error: err.message })
    publishProgress(id, { stage: 'error', message: `Error: ${err.message}`, progress: 100, status: 'ERROR' })
    return updated
  }
}

export function startRegeneration({ id, sceneNumber, customPrompt }) {
  const project = getProject(id)
  if (!project) throw new Error('Proyecto no encontrado')
  if (!project.scenes || project.scenes.length === 0) throw new Error('El proyecto no tiene escenas')
  const scene = project.scenes.find(s => s.sceneNumber === Number(sceneNumber))
  if (!scene) throw new Error('La escena indicada no existe en este Reel')
  // Si el usuario no escribe un prompt nuevo, reutilizamos el de la escena original.
  const prompt = String(customPrompt || '').trim() || scene.imagePrompt
  enqueueGeneration(
    () => runRegeneration({ project: getProject(id) || project, sceneNumber: Number(sceneNumber), customPrompt: prompt }),
    id
  )
  return getProject(id)
}

const publishingIds = new Set()

export async function approveReel(id) {
  const project = getProject(id)
  if (!project) throw new Error('Proyecto no encontrado')
  if (publishingIds.has(id) || project.status === 'PUBLICANDO') {
    throw new Error('Este Reel ya se está publicando')
  }
  if (project.status !== 'PENDIENTE_APROBACION') {
    throw new Error(
      `Solo se puede publicar un Reel pendiente de aprobación (estado actual: ${project.status})`
    )
  }
  if (!project.reelPath) throw new Error('El Reel todavía no está renderizado')

  publishingIds.add(id)
  updateProject(id, { status: 'PUBLICANDO', error: null })
  publishProgress(id, { stage: 'publish', message: 'Subiendo y publicando en Instagram…', progress: 50 })
  try {
    const result = await approveAndPublish({ project })
    const updated = updateProject(id, {
      status: result.status,
      publishMode: result.mode,
      publishMessage: result.message,
      publicUrl: result.publicUrl,
      storageProvider: result.storageProvider,
      instagramId: result.instagramId,
      permalink: result.permalink,
      error: null,
    })
    publishProgress(id, { stage: 'done', message: result.message, progress: 100, status: result.status })
    return updated
  } catch (err) {
    updateProject(id, { status: 'ERROR', error: err.message })
    publishProgress(id, { stage: 'error', message: `Error al publicar: ${err.message}`, progress: 100, status: 'ERROR' })
    throw err
  } finally {
    publishingIds.delete(id)
  }
}
