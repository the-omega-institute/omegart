import { works } from './catalog.js'
import { exhibition } from './discover.js'
import { display, thumbnail, reset, magnify, motion, pause, paused, flip, isolate, isolated } from './stage.js'

const $ = id => document.getElementById(id)
const root = document.documentElement
// WebKitGTK can pinch without emitting gesture events or reporting touch support.
document.addEventListener('touchstart', event => {
  if (event.touches.length > 1 && event.cancelable) event.preventDefault()
}, { capture: true, passive: false })
// iOS WebKit uses gesture events for the pinch that touch-action: manipulation allows.
if (navigator.maxTouchPoints > 0) {
  for (const type of ['gesturestart', 'gesturechange']) {
    document.addEventListener(type, event => event.preventDefault(), { passive: false })
  }
}
const tour = $('tour')
const { at, position, size } = exhibition(works)
const tourSeconds = 12
const t = (zh, english) => en ? english : zh
let en = 0, work, current, progress = 1, storage = true
const saved = new Set()
try {
  const data = JSON.parse(localStorage.getItem('omegart') || '{}')
  en = Number(data.en === 1)
  progress = position(data.last) || 1
  if (Array.isArray(data.ids)) {
    for (const code of data.ids) if (position(code)) saved.add(code.toUpperCase())
  }
} catch { storage = false }

function persist() {
  try {
    localStorage.setItem('omegart', JSON.stringify({ en, last: at(progress).code, ids: [...saved] }))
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
  button($('pause'), paused ? 'play' : 'pause', paused ? t('继续旋转', 'Resume rotation') : t('暂停旋转', 'Pause rotation'))
  $('pause').setAttribute('aria-pressed', paused)
  button($('save'), 'bookmark', saved.has(work.code) ? t('取消收藏', 'Unsave') : t('收藏', 'Save'))
  $('save').setAttribute('aria-pressed', saved.has(work.code))
  const full = document.fullscreenElement
  const label = full ? t('退出全屏', 'Exit fullscreen') : t('全屏', 'Fullscreen')
  button($('expand'), full ? 'shrink' : 'expand', label, label)
  $('threads').hidden = work.id !== 'hopf'
  $('threads').textContent = isolated ? t('织回', 'Reweave') : t('抽丝', 'Isolate pair')
  $('threads').setAttribute('aria-pressed', isolated)
}

function preview(i, caption) {
  const w = at(i)
  const link = document.createElement('a')
  link.href = '#' + w.code
  const label = w.code + '  ' + w.title[en]
  link.title = label
  link.setAttribute('aria-label', label)
  if (i === current) link.setAttribute('aria-current', 'true')
  link.append(thumbnail(w))
  if (caption) {
    const serial = document.createElement('span')
    serial.textContent = w.code
    link.append(w.title[en], serial)
  }
  return link
}

function strip() {
  const bar = $('strip')
  if (!bar.matches(':popover-open')) return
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
  $('count').textContent = $('number').textContent = 'Nº ' + work.code
  $('label-title').textContent = $('title').textContent = work.title[en]
  $('subtitle').textContent = work.title[1 - en]
  $('subtitle').lang = en ? 'zh-CN' : 'en'
  $('structure').textContent = work.name[en]
  $('description').textContent = work.description[en]
  $('stage').setAttribute('aria-label', work.name[en])
  $('gesture').textContent = t('拖动旋转', 'Drag to rotate')
  tour.title = t(`自动巡展，每 ${tourSeconds} 秒换一件 (A)`, `Auto tour, one work every ${tourSeconds} seconds (A)`)
  for (const [id, label] of [['more', t('更多操作', 'More controls')], ['near', t('相邻作品', 'Nearby works')]]) {
    $(id).title = label
    $(id).setAttribute('aria-label', label)
  }
  button($('info'), 'info', t('作品详情', 'About the work'))
  button($('prev'), 'arrow-left', t('上一件', 'Previous'))
  button($('next'), 'arrow-right', t('下一件', 'Next'))
  button($('discover'), 'shuffle', t('随机漫游', 'Shuffle'), t('随机漫游', 'Shuffle'))
  button($('in'), 'zoom-in', t('放大', 'Zoom in'))
  button($('out'), 'zoom-out', t('缩小', 'Zoom out'))
  button($('reset'), 'rotate-ccw', t('复位', 'Reset view'))
  for (const btn of document.querySelectorAll('.close')) button(btn, 'x', t('关闭', 'Close'))
  button($('index'), 'layout-grid', t('作品索引', 'Collection'), t('索引', 'Index'))
  button($('favorites'), 'bookmark', t('我的收藏', 'Saved'), t('我的收藏', 'Saved'))
  button($('back'), 'arrow-left', t('上一页', 'Previous page'))
  button($('forward'), 'arrow-right', t('下一页', 'Next page'))
  $('jump-label').textContent = t('作品编码', 'Work code')
  $('locate').textContent = t('前往', 'Go')
  controls()
  strip()
}

let reveal
function appear() {
  reveal?.cancel()
  if (!motion.matches) {
    reveal = $('scene').animate([{ opacity: 0.15, filter: 'blur(4px)' }, { opacity: 1, filter: 'none' }],
      { duration: 460, easing: 'cubic-bezier(.17,.7,.2,1)' })
  }
}

function route() {
  if (work) appear()
  const key = location.hash.slice(1)
  current = position(key) || 1
  work = at(current)
  if (key !== work.code) history.replaceState(null, '', '#' + work.code)
  display(work)
  annotate()
  scheduleTour()
}

function go(i) {
  if (i !== current) location.hash = at(i).code
}
function step(direction, automatic = false) {
  const next = (current - 1 + direction + size) % size + 1
  if (direction > 0 && (next > progress || next === 1)) {
    progress = next
    persist()
  }
  if (automatic) {
    history.replaceState(null, '', '#' + at(next).code)
    route()
  } else go(next)
}

let tourTimer
function canTour() {
  return tour.ariaPressed === 'true' && !document.hidden && !document.querySelector('dialog[open], :popover-open')
}

function scheduleTour() {
  clearTimeout(tourTimer)
  if (canTour()) {
    tourTimer = setTimeout(() => {
      if (canTour()) step(1, true)
    }, tourSeconds * 1000)
  }
}

function stopTour() {
  tour.ariaPressed = 'false'
  clearTimeout(tourTimer)
}
tour.onclick = () => {
  tour.ariaPressed = String(tour.ariaPressed !== 'true')
  scheduleTour()
}
document.addEventListener('visibilitychange', scheduleTour)
document.addEventListener('toggle', scheduleTour, true)
$('scene').addEventListener('pointerdown', e => {
  if (e.isPrimary && e.button === 0) stopTour()
})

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
  if (!bookmarks) {
    $('position').setCustomValidity('')
    $('position').value = at(first).code
  }
  $('collection').showModal()
}
$('index').onclick = () => {
  bookmarks = null
  $('index-title').textContent = t('作品索引', 'Collection')
  showList(1 + pageSize * Math.floor((current - 1) / pageSize))
  $('position').value = at(progress).code
  $('list').querySelector('[aria-current]').scrollIntoView({block: 'nearest'})
}
$('favorites').onclick = () => {
  bookmarks = [...saved].reverse()
  $('index-title').textContent = t('我的收藏', 'Saved')
  showList(1)
}
$('back').onclick = () => showList(first - pageSize)
$('forward').onclick = () => showList(first + pageSize)
$('position').oninput = e => e.target.setCustomValidity('')
$('jump').onsubmit = e => {
  e.preventDefault()
  const field = $('position')
  const slot = position(field.value.trim())
  if (!slot) {
    field.setCustomValidity(t('没有找到这个作品编码', 'No work matches this code'))
    field.reportValidity()
    return
  }
  stopTour()
  $('collection').close()
  go(slot)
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
$('strip').addEventListener('toggle', strip)
$('strip').onclick = e => {
  if (e.target.closest('a')) $('strip').hidePopover()
}
$('options').onclick = e => {
  if (e.target.closest('#discover, #favorites, #expand')) $('options').hidePopover()
}

function quiet(on) {
  for (const menu of [$('options'), $('strip')]) {
    if (menu.matches(':popover-open')) menu.hidePopover()
  }
  root.classList.toggle('silent', on)
  $('return').hidden = !on
  $(on ? 'stage' : 'more').focus({ preventScroll: true })
}
$('quiet').onclick = () => quiet(true)
$('return').onclick = () => quiet(false)
$('gravity').onclick = () => $('gravity').setAttribute('aria-pressed', flip())
$('threads').onclick = () => {
  if (work.id !== 'hopf') return
  isolate(!isolated)
  controls()
  appear()
}
let messageTimer
function notify(message) {
  $('notice').textContent = message
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => { $('notice').textContent = '' }, 2400)
}
$('save').onclick = () => {
  if (!saved.delete(work.code)) saved.add(work.code)
  persist()
  controls()
  if (!storage) notify(t('收藏仅在本页有效', 'Saved for this visit only'))
  else notify(saved.has(work.code) ? t('已收藏', 'Saved') : t('已取消收藏', 'Removed'))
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
$('reset').onclick = () => { reset(); controls() }
$('in').onclick = () => magnify(1.2)
$('out').onclick = () => magnify(1 / 1.2)
window.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
  if (e.key === 'ArrowLeft') step(-1)
  if (e.key === 'ArrowRight') step(1)
  if (e.repeat) return
  if (e.key === 'Escape' && !$('return').hidden) quiet(false)
  if (e.key.toLowerCase() === 'a') tour.click()
  if (e.key.toLowerCase() === 'h') quiet($('return').hidden)
  if (e.key.toLowerCase() === 'g') $('gravity').click()
  if (e.key.toLowerCase() === 't') $('threads').click()
  if (e.key === '0') $('reset').click()
})
window.addEventListener('hashchange', stopTour)
window.addEventListener('hashchange', route)
route()
