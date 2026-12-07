// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const html = readFileSync('index.html', 'utf8')
const $ = (selector) => document.querySelector(selector)
beforeEach(() => {
  vi.stubGlobal('localStorage', globalThis.jsdom.window.localStorage)
})

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

it('выбирает поездку, отмечает вещь, обновляет прогресс и применяет фильтр сервера', async () => {
  document.body.innerHTML = html.split('<body>')[1].split('</body>')[0]
  const trips = [1, 2].map((id) => ({
    id,
    name: 'Поездка ' + id,
    start_date: '2027-01-01',
    destination: 'Казань',
  }))
  let packed = false
  const fetcher = vi.fn(async (url, init) => {
    const path = new URL(url).pathname.replace('/api/v1', '')
    if (path === '/health') return Response.json({ status: 'ok' })
    if (path === '/categories')
      return Response.json([{ code: 'other', name: 'Прочее' }])
    if (path === '/trips') return Response.json(trips)
    if (path.endsWith('/progress'))
      return Response.json({
        total_items: 1,
        packed_items: Number(packed),
        progress_percent: packed ? 100 : 0,
      })
    if (path === '/items/42' && init.method === 'PATCH') {
      packed = JSON.parse(init.body).is_packed
      return Response.json({ id: 42, is_packed: packed })
    }
    if (path.endsWith('/items'))
      return Response.json(
        new URL(url).searchParams.get('is_packed') === 'false' && packed
          ? []
          : [
              {
                id: 42,
                name: 'Компас',
                quantity: 1,
                category: 'other',
                is_packed: packed,
              },
            ],
      )
    throw new Error('Неожиданный запрос ' + path)
  })
  vi.stubGlobal('fetch', fetcher)
  await import('../src/main.js')
  await vi.waitFor(() => expect($('#status').textContent).toBe('На связи'))
  $('[data-trip="2"]').click()
  await vi.waitFor(() => expect($('h3').textContent).toBe('Поездка 2'))
  $('[data-pack]').click()
  await vi.waitFor(() => expect($('progress').value).toBe(100))
  $('#packed').value = 'false'
  $('#packed').dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() =>
    expect($('.items').textContent).toContain('Список пуст'),
  )
  expect(
    fetcher.mock.calls.some(([url]) =>
      url.endsWith('/trips/2/items?is_packed=false'),
    ),
  ).toBe(true)
  expect($('progress').value).toBe(100)
})
