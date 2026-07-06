// Empty string means "relative to the current origin" — used in production,
// where the backend serves the built frontend from the same origin. Local
// dev sets VITE_API_URL explicitly since Vite and uvicorn run on separate ports.
const API_URL = import.meta.env.VITE_API_URL || ''

async function request(path, options) {
  const res = await fetch(`${API_URL}${path}`, options)
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`${options?.method || 'GET'} ${path} failed: ${res.status} ${text}`)
  }
  if (res.status === 204) return null
  return res.json()
}

export function fetchBoards() {
  return request('/api/boards')
}

export function createBoard(name) {
  return request('/api/boards', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
}

export function fetchBoard(id) {
  return request(`/api/boards/${id}`)
}

export function renameBoard(id, name) {
  return request(`/api/boards/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
}

export function updateBoardViewport(id, viewport) {
  return request(`/api/boards/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ viewport }),
  })
}

export function deleteBoard(id) {
  return request(`/api/boards/${id}`, { method: 'DELETE' })
}

export function setBoardPinned(id, pinned) {
  return request(`/api/boards/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pinned }),
  })
}

export function reorderBoards(order) {
  return request('/api/boards/reorder', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ order }),
  })
}

export async function uploadImage(file) {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${API_URL}/api/uploads`, { method: 'POST', body: form })
  if (!res.ok) throw new Error('Upload failed')
  const data = await res.json()
  return `${API_URL}${data.url}`
}

export async function fetchLinkPreview(url) {
  const res = await fetch(`${API_URL}/api/link-preview?url=${encodeURIComponent(url)}`)
  if (!res.ok) throw new Error('Link preview failed')
  return res.json()
}

export const WS_URL = API_URL
  ? API_URL.replace(/^http/, 'ws')
  : typeof window !== 'undefined'
    ? window.location.origin.replace(/^http/, 'ws')
    : ''
