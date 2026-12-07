export const DEFAULT_SERVER = 'http://localhost:8000'
const addressKey = 'trippack.server'

export function normalizeAddress(value) {
  let url
  try {
    url = new URL(value.trim())
  } catch {
    /* Report the same validation message below. */
  }
  if (
    !url ||
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'Введите адрес сервера с http:// или https:// без пароля, параметров и фрагмента.',
    )
  }
  return url.href.replace(/\/+$/, '')
}

export function readAddress(storage) {
  try {
    return normalizeAddress(storage.getItem(addressKey) || DEFAULT_SERVER)
  } catch {
    return DEFAULT_SERVER
  }
}

export function saveAddress(storage, value) {
  const address = normalizeAddress(value)
  storage.setItem(addressKey, address)
  return address
}

export function createApi(address, fetcher = fetch) {
  async function request(path, method = 'GET', body) {
    let response
    try {
      response = await fetcher(address + path, {
        method,
        signal: AbortSignal.timeout(10000),
        ...(body && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      })
    } catch {
      throw new Error('Нет ответа от сервера. Проверьте адрес и подключение.')
    }
    if (response.status === 204) return
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      const detail = data?.detail
      if (typeof detail === 'string') throw new Error(detail)
      if (Array.isArray(detail))
        throw new Error(
          'Проверьте введённые данные. ' +
            detail.map((error) => error.msg).join('. '),
        )
      throw new Error('Ошибка сервера (HTTP ' + response.status + ').')
    }
    if (data === null) throw new Error('Сервер вернул некорректный ответ.')
    return data
  }

  const trips = '/api/v1/trips'
  const items = '/api/v1/items'
  return {
    health: async () => {
      if ((await request('/health')).status !== 'ok')
        throw new Error('Сервер не подтвердил готовность.')
    },
    categories: () => request('/api/v1/categories'),
    trips: () => request(trips),
    createTrip: (data) => request(trips, 'POST', data),
    editTrip: (id, data) => request(trips + '/' + id, 'PATCH', data),
    copyTrip: (id, data) => request(trips + '/' + id + '/copy', 'POST', data),
    deleteTrip: (id) => request(trips + '/' + id, 'DELETE'),
    progress: (id) => request(trips + '/' + id + '/progress'),
    items: (id, filters = {}) => {
      const query = new URLSearchParams(
        Object.entries(filters).filter(([, value]) => value !== ''),
      )
      return request(
        trips + '/' + id + '/items' + (query.size ? '?' + query : ''),
      )
    },
    createItem: (id, data) =>
      request(trips + '/' + id + '/items', 'POST', data),
    editItem: (id, data) => request(items + '/' + id, 'PATCH', data),
    deleteItem: (id) => request(items + '/' + id, 'DELETE'),
  }
}
