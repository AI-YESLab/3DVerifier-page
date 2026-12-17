'use strict';
const $ = id => document.getElementById(id);
const state = { gallery: [], galleryIndex: 0, tasks: [], taskIndex: 0, results: null, identityTimer: null, n21Group: false };
const DATA_VERSION = '20261217-iclr27i';
const json = async name => { const r = await fetch(`data/${name}.json?v=${DATA_VERSION}`); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.json(); };

// The image dialog uses the same original asset, never a generated replacement.
function enlarge(src, caption, alt) {
  $('lightbox-image').src = src; $('lightbox-image').alt = alt || caption;
  $('lightbox-caption').textContent = caption; $('lightbox-original').href = src;
  $('lightbox').showModal();
}
document.querySelectorAll('[data-lightbox]').forEach(button => button.addEventListener('click', () => enlarge(button.dataset.lightbox, button.dataset.caption)));
$('lightbox-close').addEventListener('click', () => $('lightbox').close());
$('lightbox').addEventListener('click', e => { if (e.target === $('lightbox')) { const b = e.target.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) e.target.close(); }});

function setIdentityView(value) {
  const i = Number(value); $('identity-view').value = String(i); $('view-number').textContent = `${i + 1} / 8`;
  $('identity-source').src = `assets/identity-a-${i}.webp`; $('identity-edited').src = `assets/identity-b-${i}.webp`;
  $('identity-source').alt = `Source face, original view ${i + 1} of 8`;
  $('identity-edited').alt = `Edited face, corresponding view ${i + 1} of 8`;
}
function stopIdentity() { clearInterval(state.identityTimer); state.identityTimer = null; $('identity-toggle').textContent = 'Rotate views'; $('identity-toggle').setAttribute('aria-pressed', 'false'); }
$('identity-view').addEventListener('input', e => { stopIdentity(); setIdentityView(e.target.value); });
$('identity-toggle').addEventListener('click', () => {
  if (state.identityTimer) return stopIdentity();
  pauseOtherMedia();
  $('identity-toggle').textContent = 'Pause'; $('identity-toggle').setAttribute('aria-pressed', 'true');
  state.identityTimer = setInterval(() => setIdentityView((Number($('identity-view').value) + 1) % 8), 900);
});

function tabKeyboard(tablist) {
  tablist.addEventListener('keydown', e => {
    const tabs = [...tablist.querySelectorAll('[role=tab]')]; const i = tabs.indexOf(document.activeElement);
    if (i < 0 || !['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
    e.preventDefault(); const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (['ArrowLeft','ArrowUp'].includes(e.key) ? -1 : 1) + tabs.length) % tabs.length;
    tabs[next].focus(); tabs[next].click();
  });
}
function chooseTab(list, selected) { list.querySelectorAll('[role=tab]').forEach(t => { const active = t === selected; t.setAttribute('aria-selected', String(active)); t.tabIndex = active ? 0 : -1; }); }
function renderTasks(tasks) {
  state.tasks = tasks;
  tasks.forEach((task, i) => {
    const button = document.createElement('button'); button.className = 'task-button'; button.id = `task-tab-${i}`;
    button.setAttribute('role','tab'); button.setAttribute('aria-controls','task-panel'); button.setAttribute('aria-selected',String(i === 0)); button.tabIndex = i ? -1 : 0;
    const img = document.createElement('img'); img.src = task.image; img.alt = ''; img.loading = 'lazy';
    const label = document.createElement('span'); label.textContent = task.name;
    button.append(img,label); button.addEventListener('click', () => showTask(i)); $('task-buttons').append(button);
  }); showTask(0); tabKeyboard($('task-buttons'));
  startAutoRotation($('benchmark'), () => showTask((state.taskIndex + 1) % state.tasks.length));
}
function showTask(index) {
  state.taskIndex = index;
  const task = state.tasks[index], button = $(`task-tab-${index}`);
  chooseTab($('task-buttons'),button); $('task-panel').setAttribute('aria-labelledby',button.id);
  $('task-name').textContent = task.name; $('task-count').textContent = `${task.count} EXAMPLES`;
  $('task-image').src = task.image; $('task-image').alt = `${task.name} example: ${task.claim}`;
  $('task-claim').innerHTML = highlightClaim(task.claim, task.keys?.claim); $('task-answer').textContent = task.answer ? 'True' : 'False';
  $('task-answer').className = task.answer ? 'correct' : 'incorrect'; $('task-explanation').innerHTML = markKeys(task.explanation, task.keys?.explanation, 'key-right');
}
// Give every case a full reading interval after interaction or returning to view.
function startAutoRotation(region, advance) {
  const delay = 6000;
  let timer = null, visible = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const paused = () => !visible || document.hidden || reducedMotion.matches || $('lightbox').open || region.matches(':hover') || !!region.querySelector(':focus-visible');
  function restart() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!paused()) advance();
      restart();
    },delay);
  }
  for (const event of ['pointerenter','pointerleave','pointerup','click','keydown','focusin','focusout']) region.addEventListener(event,restart);
  document.addEventListener('visibilitychange',restart);
  $('lightbox').addEventListener('close',restart);
  reducedMotion.addEventListener('change',restart);
  const observer = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    restart();
  },{threshold:0.1});
  observer.observe(region);
}
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
// Key phrases: blue = what the requirement checks, red = the model's mistake, green = what is actually there.
const markKeys = (value, keys, cls) => (keys || []).reduce((html, key) => html.replace(escapeHTML(key), `<mark class="${cls}">${escapeHTML(key)}</mark>`), escapeHTML(value));
const highlightClaim = (value, keys) => markKeys(value, keys, 'key-claim').replace(/highlighted region/gi, '<span class="claim-highlight">$&</span>');
function fieldLabel(name) {
  const file = name === 'Requirement' ? 'requirement.png' : `${name.toLowerCase()}.svg`;
  return `<span class="field-label"><img src="assets/icons/${file}" alt="" width="18" height="18">${name}</span>`;
}
function responseMarkup(name, icon, answer, explanation, correct, keys) {
  return `<div class="example-response"><h4><img src="assets/icons/${icon}.svg" alt="" width="24" height="24">${name}</h4><div class="answer-field">${fieldLabel('Answer')}<strong class="${correct ? 'correct' : 'incorrect'}">${escapeHTML(answer)}<span class="judgment-mark" role="img" aria-label="${correct ? 'Correct' : 'Incorrect'} judgment">${correct ? '✓' : '✕'}</span></strong></div><div class="explanation-field">${fieldLabel('Explanation')}<p>${markKeys(explanation, keys, correct ? 'key-right' : 'key-wrong')}</p></div></div>`;
}
function renderCarousel(gallery) {
  state.gallery = gallery;
  const track = $('carousel-track');
  gallery.forEach((item,i) => {
    const slide = document.createElement('article');
    slide.className = 'failure-slide'; slide.id = `failure-${item.id}`;
    slide.setAttribute('role','group'); slide.setAttribute('aria-roledescription','slide');
    slide.setAttribute('aria-label',`${i + 1} of ${gallery.length}: ${item.task}`);
    slide.innerHTML = `<div class="failure-slide-heading"><span class="case-index">${String(i + 1).padStart(2,'0')}</span><h3>${escapeHTML(item.task)}</h3><p>${escapeHTML(item.title)}</p></div><div class="failure-slide-grid"><button class="failure-evidence" aria-label="Enlarge ${escapeHTML(item.task)} evidence"><img src="${escapeHTML(item.image)}" alt="${escapeHTML(item.task + ' evidence. ' + item.human_explanation)}" loading="eager"><span>View evidence full size ↗</span></button><div class="failure-slide-copy"><div class="requirement-field">${fieldLabel('Requirement')}<p>${highlightClaim(item.claim, item.keys?.claim)}</p></div><div class="response-pair">${responseMarkup('GPT-6 Astra','astra',item.model_answer,item.model_explanation,false,item.keys?.model)}${responseMarkup('Human reference','human',item.human_answer,item.human_explanation,true,item.keys?.human)}</div></div></div>`;
    slide.querySelector('.failure-evidence').addEventListener('click', () => enlarge(item.image,`${item.task} — ${item.source}. ${item.reference}`,`${item.task} evidence`));
    track.append(slide);
    const dot = document.createElement('button'); dot.type = 'button';
    dot.setAttribute('aria-label',`Go to case ${i + 1}: ${item.task}`); dot.setAttribute('aria-controls',slide.id);
    dot.addEventListener('click',() => showCase(i)); $('carousel-dots').append(dot);
  });
  showCase(0,false);
  startAutoRotation($('failure-carousel'), () => showCase(state.galleryIndex + 1,false));
}
function showCase(index, announce = true) {
  if (!state.gallery.length) return;
  const total = state.gallery.length;
  const next = (index + total) % total;
  const track = $('carousel-track');
  const slides = [...track.children];
  if (slides[state.galleryIndex]?.contains(document.activeElement)) $('carousel-viewport').focus({preventScroll:true});
  // Wrap without travelling backwards through every intermediate case.
  track.style.transition = Math.abs(next - state.galleryIndex) > 1 ? 'none' : '';
  state.galleryIndex = next;
  track.style.transform = `translateX(-${next * 100}%)`;
  slides.forEach((slide,i) => { slide.inert = i !== next; slide.setAttribute('aria-hidden',String(i !== next)); });
  [...$('carousel-dots').children].forEach((dot,i) => dot.setAttribute('aria-pressed',String(i === next)));
  $('gallery-count').textContent = `${String(next + 1).padStart(2,'0')} / ${String(total).padStart(2,'0')}`;
  if (announce) $('carousel-announcement').textContent = `Case ${next + 1} of ${total}: ${state.gallery[next].task}. ${state.gallery[next].title}`;
}
for (const [id,delta] of [['gallery-prev',-1],['gallery-next',1]]) $(id).addEventListener('click', () => showCase(state.galleryIndex + delta));
$('failure-carousel').addEventListener('keydown',e => {
  if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
  e.preventDefault();
  showCase(e.key === 'Home' ? 0 : e.key === 'End' ? state.gallery.length - 1 : state.galleryIndex + (e.key === 'ArrowLeft' ? -1 : 1));
});
let swipeStart = null, suppressSwipeClick = false;
$('carousel-viewport').addEventListener('pointerdown',e => {
  suppressSwipeClick = false;
  if (e.pointerType === 'touch' || e.pointerType === 'pen') swipeStart = {x:e.clientX,y:e.clientY,id:e.pointerId};
});
$('carousel-viewport').addEventListener('pointerup',e => {
  if (!swipeStart || e.pointerId !== swipeStart.id) return;
  const dx = e.clientX - swipeStart.x, dy = e.clientY - swipeStart.y; swipeStart = null;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { suppressSwipeClick = true; showCase(state.galleryIndex + (dx < 0 ? 1 : -1)); }
});
$('carousel-viewport').addEventListener('pointercancel',() => { swipeStart = null; });
$('carousel-viewport').addEventListener('click',e => { if (suppressSwipeClick) { e.preventDefault(); e.stopPropagation(); suppressSwipeClick = false; } },true);

function bar(name, value, kind, opts = {}) {
  const row = document.createElement('div'); row.className = 'bar-row';
  const label = document.createElement('span'); label.className = 'bar-label'; label.textContent = name;
  const track = document.createElement('div'); track.className = 'bar-track'; track.setAttribute('aria-hidden','true');
  const fill = document.createElement('div'); fill.className = `bar-fill ${kind || ''}`; fill.style.width = `${Math.max(0, Math.min(100, value))}%`; track.append(fill);
  const score = document.createElement('span'); score.className = 'bar-value';
  score.textContent = opts.valueText || (value.toFixed(1) + '%');
  row.append(label, track, score);
  return row;
}
function renderRanking(metric) {
  if (!state.results) return;
  const sorted = [...state.results.models].sort((a,b) => b[metric] - a[metric]); $('ranking-chart').replaceChildren();
  if (metric === 'overall') $('ranking-chart').append(bar('Human',state.results.human.overall,'human'));
  sorted.forEach(m => $('ranking-chart').append(bar(m.name,m[metric],m.name === 'GPT-6 Astra' ? 'astra' : '')));
  $('chart-title').textContent = {overall:'Overall accuracy',explanation:'Explanation-aware accuracy',triplet:'Triplet consistency',expTriplet:'Explanation-aware triplets'}[metric];
}
document.querySelectorAll('[data-metric]').forEach(b => b.addEventListener('click', () => { chooseTab(b.parentElement,b); renderRanking(b.dataset.metric); }));
tabKeyboard($('metric-tabs'));

function renderFinetuning(rows) {
  const ref = rows.find(r => r.kind === 'ref');
  const models = rows.filter(r => r.kind === 'paired');
  const tabs = $('ft-tabs');
  const buttons = [...tabs.querySelectorAll('[data-ft]')];
  const largestGain = Math.max(...buttons.flatMap(b => models.map(m => m[b.dataset.ft].delta)));
  const compact = window.matchMedia('(max-width: 680px)');
  const narrow = window.matchMedia('(max-width: 980px)');
  let preferred = null;

  function plot(metric, container) {
    const id = container.id;
    const reference = ref[metric].value;
    const score = value => value.toFixed(1) + '%';
    // All panels share a zero baseline and the same linear scale.
    const zero = 285;
    const y = value => zero - value * 2.72;
    // A single plot needs no space above it to align with its neighbours.
    const top = compact.matches ? Math.max(0, y(Math.max(...models.map(m => m[metric].tuned))) - 80) : 0;
    const labels = models.map(model => {
      const {base, tuned, delta} = model[metric];
      return `${model.name}: Base ${score(base)}, LoRA ${score(tuned)}, +${delta.toFixed(1)} points`;
    });

    const groups = models.map((model, index) => {
      // Draw the endpoints to scale, but label the reported (pre-rounding) gain.
      const {base, tuned, delta} = model[metric];
      const start = y(base), end = y(tuned);
      const smallGain = start - end < 22;
      return `<g transform="translate(${index ? 271 : 79} 0)">
        <rect x="-66" y="${start}" width="62" height="${zero - start}" fill="url(#${id}-hatch)"/>
        <rect x="-66" y="${start}" width="62" height="${Math.min(40, zero - start)}" fill="url(#${id}-wash)"/>
        <rect x="4" y="${start}" width="62" height="${zero - start}" fill="url(#${id}-body)"/>
        <rect x="4" y="${end}" width="62" height="${start - end}" fill="url(#${id}-gain)"/>
        <text class="ft-before" x="-35" y="${start + 16}">${score(base)}</text>
        <text class="ft-after" x="35" y="${smallGain ? start + 16 : end + 16}" fill="${smallGain ? 'currentColor' : 'white'}">${score(tuned)}</text>
        <path class="ft-arc" d="M-42 ${start - 8} C-17 ${start - 9} -35 ${end - 8} 35 ${end - 13} l-8 -5 m8 5 l-7 7"/>
        <text class="ft-delta${delta === largestGain ? ' ft-peak' : ''}" y="${end - 30}">+${delta.toFixed(1)}<tspan> pt</tspan></text>
        <text class="ft-model" y="${zero + 24}">${escapeHTML(model.name)}</text>
      </g>`;
    }).join('');

    container.innerHTML = `<svg class="ft-svg" viewBox="0 ${top} 350 ${318 - top}" role="img" aria-label="${escapeHTML(labels.join('. '))}. ${escapeHTML(ref.name)}: ${score(reference)}">
      <defs>
        <pattern id="${id}-hatch" width="5" height="5" patternUnits="userSpaceOnUse">
          <rect width="5" height="5" fill="#efeff6"/>
          <path d="M-1 1L1 -1 M0 5L5 0 M4 6L6 4" stroke="#d9d9e6"/>
        </pattern>
        <linearGradient id="${id}-wash" x2="0" y2="1">
          <stop stop-color="#e6e6ef"/><stop offset="1" stop-color="#e6e6ef" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="${id}-body" x2="0" y2="1">
          <stop stop-color="#999bf2"/><stop offset="1" stop-color="#dddffa"/>
        </linearGradient>
        <linearGradient id="${id}-gain" x2="0" y2="1">
          <stop stop-color="#4a4cc8"/><stop offset="1" stop-color="#6366eb"/>
        </linearGradient>
      </defs>
      <path class="ft-axis" d="M0 ${zero} H350"/>
      ${groups}
      <g transform="translate(175 ${y(reference)})">
        <path class="ft-rule" d="M-21 0 H21"/>
        <text class="ft-astra" y="16">${score(reference)}</text>
      </g>
    </svg>`;
  }

  function select(button) {
    chooseTab(tabs, button);
    $('ft-chart').setAttribute('aria-labelledby', button.id);
    plot(button.dataset.ft, $('ft-chart'));
  }

  // Only tab through metrics that aren't already in a dedicated panel.
  function layout() {
    const standalone = compact.matches ? 0 : narrow.matches ? 1 : 2;
    if (standalone >= 1) plot('oa', $('ft-overall'));
    if (standalone === 2) plot('expOa', $('ft-explanation'));
    const focused = tabs.contains(document.activeElement);
    tabs.replaceChildren(...buttons.slice(standalone));
    const selected = tabs.contains(preferred) ? preferred : narrow.matches ? $('ft-expOa') : $('ft-covered7');
    select(selected);
    if (focused) selected.focus({preventScroll:true});
  }

  buttons.forEach(button => button.addEventListener('click', () => {
    preferred = button;
    select(button);
  }));
  tabKeyboard(tabs);
  [compact, narrow].forEach(query => query.addEventListener('change', layout));
  layout();
}

function renderSelection(metric) {
  if (!state.results) return;
  $('selection-chart').replaceChildren();
  state.results.selection.forEach(m => $('selection-chart').append(bar(m.name, m[metric], m.kind || '')));
  const titles = { full: 'Full factual success', strict: 'Strict full success' };
  $('selection-title').textContent = titles[metric];
}
document.querySelectorAll('[data-selection]').forEach(b => b.addEventListener('click', () => { chooseTab(b.parentElement,b); $('selection-chart').setAttribute('aria-labelledby',b.id); renderSelection(b.dataset.selection); }));
tabKeyboard($('full-tab').parentElement);

function renderRefinement(metric) {
  if (!state.results?.refinement) return;
  const { total, settings } = state.results.refinement;
  $('refine-chart').replaceChildren();
  settings.forEach(s => {
    const count = s[metric];
    const pct = (count / total) * 100;
    $('refine-chart').append(bar(s.name, pct, s.kind, { valueText: `${count}/${total}` }));
  });
  const titles = {
    full: 'Full factual success (7/7)',
    noDefect: 'Full + no severe defect',
    strict: 'Full + no severe defect + source fidelity'
  };
  $('refine-title').textContent = titles[metric];
}
document.querySelectorAll('[data-refine]').forEach(b => b.addEventListener('click', () => { chooseTab(b.parentElement,b); $('refine-chart').setAttribute('aria-labelledby',b.id); renderRefinement(b.dataset.refine); }));
if ($('refine-tabs')) tabKeyboard($('refine-tabs'));

function renderResults(data) {
  state.results = data;
  renderRanking('overall');
  if (data.finetuning?.rows) renderFinetuning(data.finetuning.rows);
  renderSelection('full');
  renderRefinement('full');

  const human = document.createElement('tr');
  ['Human',data.human.overall.toFixed(1),'—','—','—'].forEach(v => {const td = document.createElement('td');td.textContent=v;human.append(td);});
  $('results-table').append(human);
  data.models.forEach(m => {
    const row = document.createElement('tr');
    [m.name,...['overall','explanation','triplet','expTriplet'].map(k => m[k].toFixed(1))].forEach(v => {const td = document.createElement('td');td.textContent=v;row.append(td);});
    $('results-table').append(row);
  });

  if (data.finetuning?.perTask && $('ft-table')) {
    data.finetuning.perTask.forEach(r => {
      const tr = document.createElement('tr');
      if (r.highlight) tr.className = 'row-highlight';
      const cells = [r.name, ...r.scores.map(v => v.toFixed(1)), r.covered7.toFixed(1), r.uncovered3.toFixed(1), r.oa.toFixed(1), r.expOa.toFixed(1)];
      cells.forEach((v, idx) => {
        const td = document.createElement('td');
        td.textContent = v;
        if (idx === 8 || idx === 11) td.className = 'col-sep';
        if (r.highlight && (idx === 0 || idx === 11 || idx === 13)) td.style.fontWeight = '600';
        tr.append(td);
      });
      $('ft-table').append(tr);
    });
  }
}

// Only one demo group moves at a time; the N21 trio is one synchronized comparison.
const n21Videos = [...document.querySelectorAll('.n21-video')];
function pauseOtherMedia(except) {
  document.querySelectorAll('video').forEach(v => { if (v !== except && !(state.n21Group && n21Videos.includes(except) && n21Videos.includes(v))) v.pause(); });
}
function resetN21Button() { $('n21-play').innerHTML = '<span aria-hidden="true">▷</span> Rotate all three'; $('n21-play').setAttribute('aria-pressed','false'); }
function stopN21() { state.n21Group = false; n21Videos.forEach(v => v.pause()); resetN21Button(); }
document.querySelectorAll('video').forEach(video => video.addEventListener('play', () => { stopIdentity(); if (!n21Videos.includes(video)) stopN21(); pauseOtherMedia(video); }));
$('n21-play').addEventListener('click',async () => {
  if (state.n21Group) return stopN21();
  pauseOtherMedia(); stopIdentity(); state.n21Group = true;
  n21Videos.forEach(v => { v.currentTime = 0; v.playbackRate = 1; });
  try { await Promise.all(n21Videos.map(v => v.play())); $('n21-play').textContent = 'Ⅱ Pause comparison'; $('n21-play').setAttribute('aria-pressed','true'); }
  catch { stopN21(); $('n21-play').textContent = 'Retry playback'; }
});
n21Videos.forEach(v => v.addEventListener('pause', () => { if (state.n21Group) stopN21(); }));
n21Videos.forEach(v => v.addEventListener('click', () => { if (state.n21Group) return stopN21(); v.paused ? v.play() : v.pause(); }));
document.addEventListener('visibilitychange', () => { if (document.hidden) { stopIdentity(); stopN21(); pauseOtherMedia(); } });
const mediaVisibility = new IntersectionObserver(entries => entries.forEach(entry => {
  if (!entry.isIntersecting) { if (entry.target.id === 'identity-toggle') stopIdentity(); else if (entry.target.classList.contains('n21-video')) { if (window.innerWidth > 680) stopN21(); else entry.target.pause(); } else entry.target.pause(); }
}),{threshold:0});
for (const video of document.querySelectorAll('video')) mediaVisibility.observe(video); mediaVisibility.observe($('identity-toggle'));
const sections = [...document.querySelectorAll('main>section[id]')];
const navObserver = new IntersectionObserver(entries => { for (const e of entries) if(e.isIntersecting){document.querySelectorAll('.nav-links a').forEach(a=>{if(a.hash===`#${e.target.id}`) a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});} },{rootMargin:'-10% 0px -65% 0px'});
sections.forEach(s=>navObserver.observe(s));

$('copy-citation').addEventListener('click', async () => {
 const text = $('citation-code').textContent;
 try { await navigator.clipboard.writeText(text); $('copy-status').textContent = 'BibTeX copied.'; }
 catch { const input = document.createElement('textarea'); input.value = text; input.style.position = 'fixed'; input.style.opacity = '0'; document.body.append(input); input.select(); const copied = document.execCommand('copy'); input.remove(); $('copy-status').textContent = copied ? 'BibTeX copied.' : 'Select and copy the BibTeX above.'; }
});

Promise.all([json('tasks'),json('gallery'),json('results'),json('site')]).then(([tasks,gallery,results,site]) => {
 site.authors.forEach((author,i)=>{if(author.url){const span=document.querySelectorAll('.authors > span')[i];const a=document.createElement('a');a.href=author.url;a.target='_blank';a.rel='noopener';a.textContent=author.name;span.firstChild.replaceWith(a);}});
 renderTasks(tasks); renderCarousel(gallery); renderResults(results);
 for (const key of ['code','benchmark','training']) { const url=site.links[key]; if(url){const old=document.querySelector(`[data-resource="${key}"]`);const a=document.createElement('a');a.href=url;a.textContent=key==='training'?'Email the authors to request access ↗':key==='benchmark'?'View on Hugging Face ↗':'Open resource ↗';if(!url.startsWith('mailto:')){a.target='_blank';a.rel='noopener';}old.replaceWith(a);const hero=document.querySelector(`[data-hero-resource="${key}"]`);if(hero){hero.href=url;hero.classList.remove('pending-link');hero.target='_blank';hero.rel='noopener';hero.querySelector('.button-note')?.remove();}}}
}).catch(err=>{console.error(err);const p=document.createElement('p');p.className='load-error wrap';p.textContent='Interactive data could not be loaded. Please reload the page or open the paper PDF.';document.querySelector('main').prepend(p);});

// Gentle pointer tilt for the hero wordmark.
const mark = document.querySelector('.project-mark');
if (mark && matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches) {
 const hero = mark.closest('.hero');
 hero.addEventListener('pointermove', e => { const r = mark.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; mark.style.setProperty('--ry', `${Math.max(-1, Math.min(1, x)) * 10}deg`); mark.style.setProperty('--rx', `${Math.max(-1, Math.min(1, y)) * -8}deg`); });
 hero.addEventListener('pointerleave', () => { mark.style.setProperty('--ry', '0deg'); mark.style.setProperty('--rx', '0deg'); });
}
