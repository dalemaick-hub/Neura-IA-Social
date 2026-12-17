import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { storage, instagram, PUBLIC_BASE_URL } from '../config.js'

const require = createRequire(import.meta.url)

const GRAPH_BASE = `https://graph.facebook.com/${instagram.graphVersion}`
const POLL_INTERVAL_MS = 5000
const POLL_MAX_ATTEMPTS = 40

// ---------- 5.1 Subida pública ----------

async function uploadToSupabase(filePath, projectId) {
  const { createClient } = require('@supabase/supabase-js')
  const client = createClient(storage.supabase.url, storage.supabase.serviceKey)
  const bucket = storage.supabase.bucket
  const objectPath = `${projectId}/reel_final.mp4`
  const buffer = fs.readFileSync(filePath)

  const { error } = await client.storage
    .from(bucket)
    .upload(objectPath, buffer, { contentType: 'video/mp4', upsert: true })
  if (error) throw new Error(`Supabase: ${error.message}`)

  const { data } = client.storage.from(bucket).getPublicUrl(objectPath)
  return data.publicUrl
}

async function uploadToCloudinary(filePath, projectId) {
  const cloudinary = require('cloudinary').v2
  cloudinary.config({
    cloud_name: storage.cloudinary.cloudName,
    api_key: storage.cloudinary.apiKey,
    api_secret: storage.cloudinary.apiSecret,
  })
  const result = await cloudinary.uploader.upload(filePath, {
    resource_type: 'video',
    folder: 'neura-social',
    public_id: `${projectId}_reel`,
    overwrite: true,
  })
  return result.secure_url
}

async function uploadToStorage({ filePath, projectId }) {
  const provider = storage.provider
  try {
    if (provider === 'supabase' && storage.supabase.url && storage.supabase.serviceKey) {
      return { url: await uploadToSupabase(filePath, projectId), provider: 'supabase', simulated: false }
    }
    if (
      provider === 'cloudinary' &&
      storage.cloudinary.cloudName &&
      storage.cloudinary.apiKey &&
      storage.cloudinary.apiSecret
    ) {
      return { url: await uploadToCloudinary(filePath, projectId), provider: 'cloudinary', simulated: false }
    }
  } catch (err) {
    throw new Error(`Subida a ${provider} falló: ${err.message}`, { cause: err })
  }

  // Modo Dry Run: no hay credenciales de almacenamiento.
  const fileName = path.basename(filePath)
  const fallbackUrl = `${PUBLIC_BASE_URL}/output/${projectId}/${fileName}`
  return { url: fallbackUrl, provider: provider || 'dry-run', simulated: true }
}

// ---------- 5.2 / 5.3 / 5.4 Publicación en Instagram ----------

async function graphPost(endpoint, params) {
  const body = new URLSearchParams({ ...params, access_token: instagram.accessToken })
  const response = await fetch(`${GRAPH_BASE}/${endpoint}`, { method: 'POST', body })
  const data = await response.json()
  if (!response.ok || data.error) {
    throw new Error(data?.error?.message || `Graph API ${response.status}`)
  }
  return data
}

async function graphGet(endpoint, fields) {
  // Token en el header, no en la query string (evita que quede en logs).
  const url = `${GRAPH_BASE}/${endpoint}?fields=${fields}`
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${instagram.accessToken}` },
  })
  const data = await response.json()
  if (!response.ok || data.error) {
    throw new Error(data?.error?.message || `Graph API ${response.status}`)
  }
  return data
}

async function createContainer({ videoUrl, caption }) {
  return graphPost(`${instagram.accountId}/media`, {
    media_type: 'REELS',
    video_url: videoUrl,
    caption,
    share_to_feed: 'true',
  })
}

async function waitForProcessing(creationId) {
  for (let attempt = 0; attempt < POLL_MAX_ATTEMPTS; attempt += 1) {
    const status = await graphGet(creationId, 'status_code,status')
    if (status.status_code === 'FINISHED') return status
    if (status.status_code === 'ERROR') throw new Error(`Instagram rechazó el video: ${status.status || 'ERROR'}`)
    await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS))
  }
  throw new Error('Instagram tardó demasiado en procesar el Reel')
}

async function publishContainer(creationId) {
  return graphPost(`${instagram.accountId}/media_publish`, { creation_id: creationId })
}

// ---------- Orquestación ----------

export async function approveAndPublish({ project }) {
  const filePath = project.reelPath
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error('No existe el archivo reel_final.mp4 para publicar')
  }

  const upload = await uploadToStorage({ filePath, projectId: project.id })

  // 5.0 Modo Simulación: falta token de Instagram.
  if (!instagram.accessToken || !instagram.accountId) {
    return {
      mode: 'dry-run',
      status: 'LISTO_PARA_PUBLICAR',
      message: 'LISTO_PARA_PUBLICAR (Falta Token IG)',
      publicUrl: upload.url,
      storageProvider: upload.provider,
      instagramId: null,
      permalink: null,
    }
  }

  const container = await createContainer({ videoUrl: upload.url, caption: project.instagramCaption || '' })
  const creationId = container.id
  await waitForProcessing(creationId)
  const published = await publishContainer(creationId)

  // El ID numérico NO es el shortcode de la URL: el permalink real
  // se pide a la Graph API. Si falla, queda null (nunca una URL inventada).
  let permalink
  try {
    const media = await graphGet(published.id, 'permalink')
    permalink = media.permalink || null
  } catch {
    permalink = null // se publica igual; solo falta el enlace
  }

  return {
    mode: 'live',
    status: 'PUBLICADO',
    message: 'Reel publicado en Instagram',
    publicUrl: upload.url,
    storageProvider: upload.provider,
    instagramId: published.id,
    permalink,
  }
}
