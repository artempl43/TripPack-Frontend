import { describe, expect, it, vi } from 'vitest'
import {
  createApi,
  DEFAULT_SERVER,
  normalizeAddress,
  readAddress,
  saveAddress,
} from '../src/api.js'

describe('Адрес сервера', () => {
  it.each([
    '',
    'server',
    'ftp://host',
    'https://u:p@host',
    'https://host?q=1',
    'https://host/#x',
  ])('отклоняет %s', (value) => {
    expect(() => normalizeAddress(value)).toThrow('Введите адрес')
  })
  it('сохраняет только нормализованный адрес и читает его после перезагрузки', () => {
    const values = new Map()
    const storage = {
      getItem: (key) => values.get(key),
      setItem: (key, value) => values.set(key, value),
    }
    expect(readAddress(storage)).toBe(DEFAULT_SERVER)
    saveAddress(storage, ' https://example.org/backend/// ')
    expect(readAddress(storage)).toBe('https://example.org/backend')
    expect([...values.keys()]).toEqual(['trippack.server'])
    expect(() => saveAddress(storage, 'broken')).toThrow()
    expect(readAddress(storage)).toBe('https://example.org/backend')
    values.set('trippack.server', 'broken')
    expect(readAddress(storage)).toBe(DEFAULT_SERVER)
  })
})

describe('Клиент TripPack', () => {
  it('сохраняет значение false в фильтре и пропускает пустую категорию', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json([]))
    await createApi('https://example.org', fetcher).items(2, {
      category: '',
      is_packed: false,
    })
    expect(fetcher.mock.calls[0][0]).toBe(
      'https://example.org/api/v1/trips/2/items?is_packed=false',
    )
  })
  it('отправляет JSON для отметки и принимает 204 при удалении', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ is_packed: true }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    const api = createApi(DEFAULT_SERVER, fetcher)
    await api.editItem(3, { is_packed: true })
    expect(fetcher.mock.calls[0][1]).toMatchObject({
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: '{"is_packed":true}',
    })
    expect(await api.deleteItem(3)).toBeUndefined()
  })
  it.each([
    [
      Response.json({ detail: 'Поездка удалена' }, { status: 404 }),
      'Поездка удалена',
    ],
    [
      Response.json({ detail: [{ msg: 'Ошибка даты' }] }, { status: 422 }),
      'Ошибка даты',
    ],
    [new Response('unavailable', { status: 503 }), 'HTTP 503'],
    [new Response('<html>'), 'некорректный ответ'],
  ])('объясняет ошибки ответа', async (response, expected) => {
    await expect(
      createApi(DEFAULT_SERVER, async () => response).trips(),
    ).rejects.toThrow(expected)
  })
  it('показывает ошибку соединения', async () => {
    await expect(
      createApi(
        DEFAULT_SERVER,
        vi.fn().mockRejectedValue(new TypeError()),
      ).health(),
    ).rejects.toThrow('Нет ответа')
  })
})
