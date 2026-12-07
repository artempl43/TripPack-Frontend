import './style.css'
import { createApi, readAddress, saveAddress } from './api.js'

const icons = import.meta.glob(
  '/node_modules/lucide-static/icons/{backpack,settings,plus,list-checks,x,luggage,map-pinned,pencil,copy,trash-2,package-open,chevron-right}.svg',
  { eager: true, query: '?raw', import: 'default' },
)
const icon = (name) =>
  icons['/node_modules/lucide-static/icons/' + name + '.svg']
const $ = (selector) => document.querySelector(selector)
const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ],
  )
const action = (name, label, symbol, id = '') =>
  `<button class="icon" data-action="${name}" data-id="${escape(id)}" title="${escape(label)}" aria-label="${escape(label)}">${icon(symbol)}</button>`
const empty = (symbol, title, hint) =>
  `<div class="empty"><span>${icon(symbol)}</span><strong>${title}</strong><p>${hint}</p></div>`
const date = (value) => escape(value.split('-').reverse().join('.'))
const options = (values, selected) =>
  values
    .map(
      ([value, name]) =>
        `<option value="${escape(value)}" ${value === selected ? 'selected' : ''}>${escape(name)}</option>`,
    )
    .join('')
const field = (name, label, value = '', type = 'text', attrs = 'required') =>
  `<label>${label}<input name="${name}" type="${type}" value="${escape(value)}" ${attrs}></label>`

let address = readAddress(localStorage)
let api = createApi(address)
let trips = [],
  categories = [],
  items = []
let trip,
  progress,
  connected = false,
  busy = false,
  submit
let filters = { category: '', is_packed: '' }
const dialog = $('#dialog')
const form = $('#form')
document.querySelectorAll('[data-icon]').forEach((el) => {
  el.innerHTML = icon(el.dataset.icon)
})

function message(el, value = '') {
  el.textContent = value
  el.hidden = !value
}

async function run(task) {
  if (busy) return
  busy = true
  $('#workspace').inert = true
  form.inert = true
  const controls = [
    ...document.querySelectorAll(
      'button:enabled, select:enabled, input:enabled, textarea:enabled',
    ),
  ]
  controls.forEach((control) => {
    control.disabled = true
  })
  message($('#error'))
  message($('#form-error'))
  try {
    await task()
  } catch (error) {
    message($(dialog.open ? '#form-error' : '#error'), error.message)
  } finally {
    busy = false
    $('#workspace').inert = false
    form.inert = false
    controls.forEach((control) => {
      control.disabled = false
    })
    render()
  }
}

function render() {
  $('#status').textContent = connected ? 'На связи' : 'Нет подключения'
  $('#status').classList.toggle('online', connected)
  $('#new-trip').disabled = !connected
  $('#trip-count').textContent = connected ? trips.length : '—'
  $('#trips').innerHTML = trips.length
    ? trips
        .map(
          (
            t,
          ) => `<button class="trip ${t.id === trip?.id ? 'current' : ''}" data-trip="${escape(t.id)}" aria-pressed="${t.id === trip?.id}">
    ${icon('luggage')}<span><b>${escape(t.name)}</b><small>${escape(t.destination)}</small></span>${icon('chevron-right')}</button>`,
        )
        .join('')
    : empty(
        'map-pinned',
        connected ? 'Пока нет поездок' : 'Поездки недоступны',
        connected
          ? 'Добавьте свою первую поездку.'
          : 'Проверьте подключение к серверу.',
      )
  if (!trip) {
    $('#detail').innerHTML = empty(
      'backpack',
      'Поездка не выбрана',
      'Выберите поездку слева, чтобы открыть список вещей.',
    )
    return
  }
  const codes = categories.map((c) => [c.code, c.name])
  $('#detail').innerHTML =
    `<div class="trip-head"><div><h3>${escape(trip.name)}</h3><div class="meta">${icon('map-pinned')}${escape(trip.destination)} · ${date(trip.start_date)}${trip.end_date ? ' — ' + date(trip.end_date) : ''}</div></div>
    <div class="actions">${action('edit-trip', 'Изменить поездку', 'pencil')}${action('copy', 'Копировать поездку', 'copy')}${action('delete-trip', 'Удалить поездку', 'trash-2')}</div></div>
    ${trip.description ? '<p class="description">' + escape(trip.description) + '</p>' : ''}
    <div class="progress"><div><b>Прогресс сборов</b><strong>${progress ? escape(progress.progress_percent) + '%' : '—'}</strong></div>
    <progress aria-label="Прогресс сборов" max="100" value="${escape(progress?.progress_percent ?? 0)}"></progress>
    <small>${progress ? 'Собрано ' + escape(progress.packed_items) + ' из ' + escape(progress.total_items) : 'Данные недоступны'}</small></div>
    <div class="filters"><label>Категория<select id="category">${options([['', 'Все категории'], ...codes], filters.category)}</select></label>
    <label>Состояние<select id="packed">${options(
      [
        ['', 'Все вещи'],
        ['false', 'Не собраны'],
        ['true', 'Собраны'],
      ],
      filters.is_packed,
    )}</select></label>
    <button class="primary" data-action="add">${icon('plus')}Добавить вещь</button></div>
    <div class="items">${
      items
        .map(
          (
            item,
          ) => `<div class="item"><label class="item-name"><input type="checkbox" data-pack="${escape(item.id)}" ${item.is_packed ? 'checked' : ''}><span><b>${escape(item.name)}</b><small>${escape(categories.find((c) => c.code === item.category)?.name)} · ${escape(item.quantity)} шт.</small></span></label>
    <div class="actions">${action('edit', 'Изменить ' + item.name, 'pencil', item.id)}${action('delete', 'Удалить ' + item.name, 'trash-2', item.id)}</div></div>`,
        )
        .join('') ||
      empty(
        'package-open',
        progress ? 'Список пуст' : 'Список недоступен',
        filters.category || filters.is_packed
          ? 'Измените фильтры для просмотра других вещей.'
          : 'Здесь появятся вещи для поездки.',
      )
    }</div>`
}

async function loadDetails() {
  items = []
  progress = null
  if (trip)
    [items, progress] = await Promise.all([
      api.items(trip.id, filters),
      api.progress(trip.id),
    ])
}

async function loadTrips(id) {
  trips = await api.trips()
  trip = trips.find((t) => t.id === id) || trips[0]
  filters = { category: '', is_packed: '' }
  await loadDetails()
}

async function connect() {
  connected = false
  trips = []
  trip = null
  await api.health()
  categories = await api.categories()
  await loadTrips()
  connected = true
}

function openForm(title, content, label, handler) {
  $('#modal-title').textContent = title
  $('#fields').innerHTML = content
  $('#submit').textContent = label
  message($('#form-error'))
  submit = handler
  dialog.showModal()
}

function tripForm(mode) {
  const t = mode === 'new' ? {} : trip
  const titles = {
    new: 'Новая поездка',
    copy: 'Копирование поездки',
    edit: 'Редактирование поездки',
  }
  openForm(
    titles[mode],
    field('name', 'Название', mode === 'copy' ? t.name + ' (копия)' : t.name) +
      field('destination', 'Направление', t.destination) +
      '<div class="dates">' +
      field('start_date', 'Начало', t.start_date, 'date') +
      field('end_date', 'Окончание', t.end_date, 'date', '') +
      '</div>' +
      `<label>Описание<textarea name="description">${escape(t.description)}</textarea></label>`,
    mode === 'copy' ? 'Копировать' : 'Сохранить',
    async (data) => {
      if (!data.name || !data.destination)
        throw new Error('Заполните название и направление.')
      if (data.end_date && data.end_date < data.start_date)
        throw new Error('Окончание поездки раньше даты начала.')
      data.end_date ||= null
      data.description ||= null
      const result =
        mode === 'new'
          ? await api.createTrip(data)
          : mode === 'copy'
            ? await api.copyTrip(t.id, data)
            : await api.editTrip(t.id, data)
      dialog.close()
      await loadTrips(result.id)
    },
  )
}

function itemForm(item) {
  openForm(
    item ? 'Редактирование вещи' : 'Новая вещь',
    field('name', 'Название', item?.name) +
      `<label>Категория<select name="category">${options(
        categories.map((c) => [c.code, c.name]),
        item?.category || 'other',
      )}</select></label>` +
      field(
        'quantity',
        'Количество',
        item?.quantity ?? 1,
        'number',
        'required min="1" step="1"',
      ),
    'Сохранить',
    async (data) => {
      data.quantity = Number(data.quantity)
      if (
        !data.name ||
        !Number.isSafeInteger(data.quantity) ||
        data.quantity < 1
      )
        throw new Error('Укажите название и положительное целое количество.')
      if (item) await api.editItem(item.id, data)
      else await api.createItem(trip.id, data)
      dialog.close()
      await loadDetails()
    },
  )
}

function remove(item) {
  const title = item ? 'Удалить вещь?' : 'Удалить поездку?'
  openForm(
    title,
    `<p>«${escape((item || trip).name)}» будет удалена${item ? '' : ' вместе со списком вещей'}.</p>`,
    'Удалить',
    async () => {
      if (item) await api.deleteItem(item.id)
      else await api.deleteTrip(trip.id)
      dialog.close()
      if (item) await loadDetails()
      else await loadTrips()
    },
  )
}

$('#settings').onclick = () =>
  openForm(
    'Настройки сервера',
    field('address', 'Адрес сервера', address, 'url'),
    'Сохранить и проверить',
    async (data) => {
      address = saveAddress(localStorage, data.address)
      api = createApi(address)
      await connect()
      dialog.close()
    },
  )
$('#new-trip').onclick = () => tripForm('new')
$('#trips').onclick = (event) => {
  const button = event.target.closest('[data-trip]')
  if (button)
    run(async () => {
      trip = trips.find((t) => t.id === Number(button.dataset.trip))
      filters = { category: '', is_packed: '' }
      await loadDetails()
    })
}
$('#detail').onclick = (event) => {
  const button = event.target.closest('[data-action]')
  if (!button) return
  const item = items.find((i) => i.id === Number(button.dataset.id))
  switch (button.dataset.action) {
    case 'add':
      return itemForm()
    case 'edit':
      return itemForm(item)
    case 'delete':
      return remove(item)
    case 'delete-trip':
      return remove()
    case 'edit-trip':
      return tripForm('edit')
    case 'copy':
      return tripForm('copy')
  }
}
$('#detail').onchange = (event) =>
  run(async () => {
    const target = event.target
    if (target.dataset.pack)
      await api.editItem(Number(target.dataset.pack), {
        is_packed: target.checked,
      })
    else
      filters = {
        category: $('#category').value,
        is_packed: $('#packed').value,
      }
    await loadDetails()
  })
dialog.setAttribute('aria-labelledby', 'modal-title')
dialog.oncancel = (event) => {
  if (busy) event.preventDefault()
}
$('.close').onclick = $('.cancel').onclick = () => dialog.close()
form.onsubmit = (event) => {
  event.preventDefault()
  const data = Object.fromEntries(
    [...new FormData(form)].map(([key, value]) => [key, value.trim()]),
  )
  run(() => submit(data))
}
run(connect)
