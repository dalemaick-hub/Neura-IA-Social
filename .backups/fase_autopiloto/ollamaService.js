const OLLAMA_BASE_URL = 'http://localhost:11434'

export async function fetchLocalModels() {
  const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`)
  if (!response.ok) {
    throw new Error('No se pudo conectar con Ollama en localhost:11434')
  }
  const data = await response.json()
  return Array.isArray(data.models) ? data.models.map(m => m.name) : []
}

export async function generateWithOllama({ model, prompt }) {
  const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
    }),
  })

  if (!response.ok) {
    throw new Error(`Error de Ollama (${response.status})`)
  }

  const data = await response.json()
  return (data.response || '').trim()
}
