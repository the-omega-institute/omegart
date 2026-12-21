import { works } from './catalog.js'
import { discovery } from './discover.js'
import { display, reset, magnify, motion, pause, paused } from './stage.js'

const $ = id => document.getElementById(id)
const root = document.documentElement
const limit = 999999
const number = id => /^discover-[1-9]\d{0,5}$/.test(id) ? Number(id.slice(9)) : 0
const permanent = new Map(works.map(w => [w.id, w]))
const resolve = id => permanent.get(id) || (number(id) ? discovery(number(id)) : null)
let en = 0, work, progress = 0, storage = true
const saved = new Set()
try {
  const data = JSON.parse(localStorage.getItem('omega-art') || '{}')
  en = Number(data.en === 1)
  progress = number('discover-' + data.progress)
  if (Array.isArray(data.ids)) {
    for (const id of data.ids) if (typeof id === 'string' && resolve(id)) saved.add(id)
  }
} catch { storage = false }

const t = (zh, english) => en ? english : zh
function persist() {
  try {
    localStorage.setItem('omega-art', JSON.stringify({ en, progress, ids: [...saved] }))
  } catch { storage = false }
}

function button(element, icon, label, text = '') {
  element.title = label
  element.setAttribute('aria-label', label)
  element.innerHTML = '<svg aria-hidden="true"><use href="#icon-' + icon + '"/></svg>'
  if (text) element.append(text)
}

function controls() {
  button($('pause'), paused ? 'play' : 'pause', paused ? t('继续旋转', 'Play') : t('暂停旋转', 'Pause'))
  $('pause').setAttribute('aria-pressed', paused)
  button($('save'), 'bookmark', saved.has(work.id) ? t('取消收藏', 'Unsave') : t('收藏', 'Save'))
  $('save').setAttribute('aria-pressed', saved.has(work.id))
  button($('expand'), document.fullscreenElement ? 'shrink' : 'expand',
    document.fullscreenElement ? t('退出全屏', 'Exit fullscreen') : t('全屏', 'Fullscreen'))
}

function annotate() {
  root.lang = en ? 'en' : 'zh-CN'
  document.title = work.title[en] + ' · Omega Art'
  $('lang').textContent = t('EN', '中文')
  $('lang').title = t('English', '简体中文')
  const names = en ? ['Observatory', 'Station', 'Forms', 'Discovery'] : ['观测台', '空间站', '形态', '新发现']
  const n = number(work.id)
  const i = n || works.indexOf(work) + 1
  const code = String(i).padStart(n ? 6 : 2, '0')
  $('count').textContent = n ? '#' + code : code + ' / ' + works.length
  $('number').textContent = names[work.group] + '   ' + code
  $('series').textContent = names[work.group] + '   /   ' + work.title[1 - en]
  $('label-title').textContent = $('title').textContent = work.title[en]
  $('structure').textContent = work.name[en]
  $('description').textContent = work.description[en]
  $('stage').setAttribute('aria-label', work.name[en])
  $('stage').title = t('拖动旋转，滚轮缩放', 'Drag to rotate, scroll to zoom')
  $('ruler').replaceChildren()
  for (let k = 0; k < (n ? 4 : works.length); k++) {
    const tick = document.createElement('i')
    if (k === (i - 1) % (n ? 4 : works.length)) tick.className = 'current'
    $('ruler').append(tick)
  }
  button($('info'), 'info', work.name[en], work.name[en])
  button($('prev'), 'arrow-left', t('上一件', 'Previous'))
  button($('next'), 'arrow-right', t('下一件', 'Next'))
  button($('discover'), 'shuffle', t('发现新结构', 'Discover'), t('发现新结构', 'Discover'))
  button($('in'), 'zoom-in', t('放大', 'Zoom in'))
  button($('out'), 'zoom-out', t('缩小', 'Zoom out'))
  button($('reset'), 'rotate-ccw', t('复位', 'Reset view'))
  for (const btn of document.querySelectorAll('.close')) button(btn, 'x', t('关闭', 'Close'))
  $('index-title').textContent = t('作品索引', 'Collection')
  button($('index'), 'layout-grid', $('index-title').textContent, $('index-title').textContent)
  controls()
}

function route() {
  const id = location.hash.slice(1)
  work = resolve(id) || works[0]
  if (id && id !== work.id) history.replaceState(null, '', '#' + work.id)
  display(work)
  annotate()
}
function go(id) {
  if (work.id !== id) location.hash = id
}
function step(direction) {
  const n = number(work.id)
  if (!n) return go(works[(works.indexOf(work) + direction + works.length) % works.length].id)
  const next = (n - 1 + direction + limit) % limit + 1
  if (direction > 0 && (next > progress || n === limit)) {
    progress = next
    persist()
  }
  go('discover-' + next)
}

function list(section, heading, entries) {
  section.replaceChildren()
  if (!entries.length) return
  const h = document.createElement('h3')
  h.textContent = heading
  section.append(h)
  for (const w of entries) {
    const link = document.createElement('a')
    link.href = '#' + w.id
    if (w.id === work.id) link.setAttribute('aria-current', 'true')
    const detail = document.createElement('small')
    detail.textContent = w.name[en]
    link.append(w.title[en], detail)
    section.append(link)
  }
}

$('index').onclick = () => {
  list($('saved'), t('我的收藏', 'Saved'), [...saved].reverse().map(resolve))
  list($('permanent'), t('常设展', 'Permanent works'), works)
  $('collection').showModal()
  $('collection').querySelector('.list').scrollTop = 0
}
$('info').onclick = () => $('label').showModal()
for (const modal of document.querySelectorAll('dialog')) {
  modal.onclick = e => {
    if (e.target.closest('.close, a')) modal.close()
  }
}
$('prev').onclick = () => step(-1)
$('next').onclick = () => step(1)
$('discover').onclick = () => {
  progress = progress % limit + 1
  if (number(work.id) === progress) progress = progress % limit + 1
  persist()
  go('discover-' + progress)
}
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
