import fs from 'node:fs'
import { POSTS_DB, ensureBaseDirs } from './config.js'

function readAll() {
  ensureBaseDirs()
  try {
    const raw = fs.readFileSync(POSTS_DB, 'utf8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeAll(items) {
  ensureBaseDirs()
  // Escritura atómica: temporal + rename, para no corromper posts.json
  // si el proceso muere a mitad de escritura.
  const tmpPath = `${POSTS_DB}.tmp-${process.pid}`
  fs.writeFileSync(tmpPath, JSON.stringify(items, null, 2), 'utf8')
  fs.renameSync(tmpPath, POSTS_DB)
}

export function listProjects() {
  return readAll().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
}

export function getProject(id) {
  return readAll().find(p => p.id === id) || null
}

export function saveProject(project) {
  const items = readAll()
  const index = items.findIndex(p => p.id === project.id)
  if (index >= 0) items[index] = project
  else items.push(project)
  writeAll(items)
  return project
}

export function updateProject(id, patch) {
  const items = readAll()
  const index = items.findIndex(p => p.id === id)
  if (index < 0) return null
  items[index] = { ...items[index], ...patch, updatedAt: new Date().toISOString() }
  writeAll(items)
  return items[index]
}

export function deleteProject(id) {
  const items = readAll()
  const remaining = items.filter(p => p.id !== id)
  if (remaining.length === items.length) return false
  writeAll(remaining)
  return true
}
