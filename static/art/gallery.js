import { works } from './catalog.js'
import { exhibition } from './discover.js'
import { display, thumbnail, reset, magnify, motion, pause, paused } from './stage.js'

const $ = id => document.getElementById(id)
const root = document.documentElement
const { at, position, size } = exhibition(works)
const code = i => String(i).padStart(3, '0')
const t = (zh, english) => en ? english : zh
let en = 0, work, current, progress = 1, storage = true
const saved = new Set()
try {
  const data = JSON.parse(localStorage.getItem('omegart') || localStorage.getItem('omega-art') || '{}')
  en = Number(data.en === 1)
  progress = position(data.last) || position('discover-' + data.progress) || 1
  if (Array.isArray(data.ids)) {
    for (const id of data.ids) if (typeof id === 'string' && position(id)) saved.add(id)
  }
} catch { storage = false }

function persist() {
  try {
    localStorage.setItem('omegart', JSON.stringify({ en, last: at(progress).id, ids: [...saved] }))
  } catch { storage = false }
}

function button(element, icon, label, text = '') {
  element.title = label
  element.setAttribute('aria-label', label)
  element.innerHTML = '<svg aria-hidden="true"><use href="#icon-' + icon + '"/></svg>'
  if (text) {
    const span = document.createElement('span')
    span.textContent = text
    element.append(span)
  }
}

function controls() {
  button($('pause'), paused ? 'play' : 'pause', paused ? t('继续旋转', 'Play') : t('暂停旋转', 'Pause'))
  $('pause').setAttribute('aria-pressed', paused)
  button($('save'), 'bookmark', saved.has(work.id) ? t('取消收藏', 'Unsave') : t('收藏', 'Save'))
  $('save').setAttribute('aria-pressed', saved.has(work.id))
  button($('expand'), document.fullscreenElement ? 'shrink' : 'expand',
    document.fullscreenElement ? t('退出全屏', 'Exit fullscreen') : t('全屏', 'Fullscreen'))
}

function preview(i, caption) {
  const w = at(i)
  const link = document.createElement('a')
  link.href = '#' + w.id
  const label = code(i) + '  ' + w.title[en]
  link.title = label
  link.setAttribute('aria-label', label)
  if (i === current) link.setAttribute('aria-current', 'true')
  link.append(thumbnail(w))
  if (caption) link.append(label)
  return link
}

function strip() {
  const bar = $('strip')
  const count = Math.max(3, Math.min(11, Math.floor(bar.clientWidth / (innerWidth < 760 ? 63 : 103))))
  const start = Math.min(size - count + 1, Math.max(1, current - Math.floor(count / 2)))
  const focus = bar.contains(document.activeElement)
  bar.replaceChildren(...Array.from({ length: count }, (_, j) => preview(start + j, false)))
  if (focus) bar.querySelector('[aria-current]').focus({ preventScroll: true })
}

function annotate() {
  root.lang = en ? 'en' : 'zh-CN'
  document.title = work.title[en] + ' · Omegart'
  $('lang').textContent = t('EN', '中文')
  $('lang').title = t('English', '简体中文')
  $('count').textContent = $('number').textContent = 'Nº ' + code(current)
  $('label-title').textContent = $('title').textContent = work.title[en]
  $('subtitle').textContent = work.title[1 - en]
  $('subtitle').lang = en ? 'zh-CN' : 'en'
  $('structure').textContent = work.name[en]
  $('description').textContent = work.description[en]
  $('stage').setAttribute('aria-label', work.name[en])
  $('gesture').textContent = t('拖动旋转', 'Drag to rotate')
  button($('info'), 'info', t('作品详情', 'About the work'), work.name[en])
  button($('prev'), 'arrow-left', t('上一件', 'Previous'))
  button($('next'), 'arrow-right', t('下一件', 'Next'))
  button($('discover'), 'shuffle', t('随机漫游', 'Shuffle'), t('随机漫游', 'Shuffle'))
  button($('in'), 'zoom-in', t('放大', 'Zoom in'))
  button($('out'), 'zoom-out', t('缩小', 'Zoom out'))
  button($('reset'), 'rotate-ccw', t('复位', 'Reset view'))
  for (const btn of document.querySelectorAll('.close')) button(btn, 'x', t('关闭', 'Close'))
  button($('index'), 'layout-grid', t('作品索引', 'Collection'), t('作品索引', 'Collection'))
  button($('favorites'), 'bookmark', t('我的收藏', 'Saved'), t('我的收藏', 'Saved'))
  button($('back'), 'arrow-left', t('上一页', 'Previous page'))
  button($('forward'), 'arrow-right', t('下一页', 'Next page'))
  $('jump-label').textContent = t('作品编号', 'Work number')
  $('position').max = size
  $('locate').textContent = t('前往', 'Go')
  controls()
  strip()
}

function route() {
  const id = location.hash.slice(1)
  current = position(id) || 1
  work = at(current)
  if (id && id !== work.id) history.replaceState(null, '', '#' + work.id)
  display(work)
  annotate()
}

function go(i) {
  if (i !== current) location.hash = at(i).id
}
function step(direction) {
  const next = (current - 1 + direction + size) % size + 1
  if (direction > 0 && (next > progress || next === 1)) {
    progress = next
    persist()
  }
  go(next)
}

const pageSize = 24
let first, bookmarks
function showList(start) {
  first = start
  const length = bookmarks ? bookmarks.length : size
  const count = Math.min(pageSize, length - first + 1)
  const list = $('list')
  list.replaceChildren(...Array.from({ length: count }, (_, j) =>
    preview(bookmarks ? position(bookmarks[first + j - 1]) : first + j, true)))
  if (!count) {
    const hint = document.createElement('p')
    hint.textContent = t('点作品旁的书签，即可收藏到这里。', 'Use the bookmark beside a work to save it here.')
    list.append(hint)
  }
  list.scrollTop = 0
  $('collection').querySelector('.pages').hidden = length <= pageSize
  $('back').disabled = first === 1
  $('forward').disabled = first + pageSize > length
  $('jump').hidden = !!bookmarks
  $('position').value = first
  $('collection').showModal()
}
$('index').onclick = () => {
  bookmarks = null
  $('index-title').textContent = t('作品索引', 'Collection')
  showList(1 + pageSize * Math.floor((current - 1) / pageSize))
  $('position').value = progress
  $('list').querySelector('[aria-current]').scrollIntoView({block: 'nearest'})
}
$('favorites').onclick = () => {
  bookmarks = [...saved].reverse()
  $('index-title').textContent = t('我的收藏', 'Saved')
  showList(1)
}
$('back').onclick = () => showList(first - pageSize)
$('forward').onclick = () => showList(first + pageSize)
$('jump').onsubmit = e => {
  e.preventDefault()
  $('collection').close()
  go($('position').valueAsNumber)
}
$('info').onclick = () => $('label').showModal()
for (const modal of document.querySelectorAll('dialog')) {
  modal.onclick = e => {
    if (e.target.closest('.close, a') || e.target === modal && !modal.matches(':hover')) modal.close()
  }
}
$('prev').onclick = () => step(-1)
$('next').onclick = () => step(1)
$('discover').onclick = () => go(1 + (current + Math.floor(Math.random() * (size - 1))) % size)
window.addEventListener('resize', strip)
let messageTimer
function notify(message) {
  $('notice').textContent = message
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => { $('notice').textContent = '' }, 2400)
}
$('save').onclick = () => {
  if (!saved.delete(work.id)) saved.add(work.id)
  persist()
  controls()
  if (!storage) notify(t('收藏仅在本页有效', 'Saved for this visit only'))
  else notify(saved.has(work.id) ? t('已收藏', 'Saved') : t('已取消收藏', 'Removed'))
}
$('lang').onclick = () => {
  en = 1 - en
  persist()
  annotate()
}
$('expand').hidden = !document.fullscreenEnabled
$('expand').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await root.requestFullscreen()
  } catch { notify(t('当前无法进入全屏', 'Fullscreen unavailable')) }
}
document.addEventListener('fullscreenchange', controls)
$('pause').onclick = () => { pause(!paused); controls() }
motion.onchange = () => { pause(motion.matches); controls() }
$('reset').onclick = reset
$('in').onclick = () => magnify(1.2)
$('out').onclick = () => magnify(1 / 1.2)
window.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
  if (e.key === 'ArrowLeft') step(-1)
  if (e.key === 'ArrowRight') step(1)
})
window.addEventListener('hashchange', route)
route()
