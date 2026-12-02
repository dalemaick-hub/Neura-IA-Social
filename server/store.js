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
  fs.writeFileSync(POSTS_DB, JSON.stringify(items, null, 2), 'utf8')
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
  const items = readAll().filter(p => p.id !== id)
  writeAll(items)
}
