import { open, unlock } from './crypto.js';
import { createChart, groupDays } from './chart.js';
import { NAMES, counted, day as dayLabel, dayAndMonth, decimal, duration, fullDay, longTime, moment, noun, number, numericDay, today } from './format.js';
import { NETWORKS, buildModel, reactions, watchTime } from './model.js';

const REMEMBER = 30 * 864e5;
const PAGE = 10;
const MIN_VIEWS = 50; // pri menšom počte zhliadnutí je pomer reakcií iba náhoda
const VIEWS = ['zhliadnutie', 'zhliadnutia', 'zhliadnutí'];
const WHERE = { all: 'na všetkých sieťach', instagram: 'na Instagrame', shorts: 'na YouTube Shorts', youtube: 'vo videách na YouTube', tiktok: 'na TikToku' };

const $ = (selector, root = document) => root.querySelector(selector);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function node(tag, { class: name, ...props } = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  if (name) element.className = name;
  element.append(...children.filter((child) => child !== null && child !== undefined));
  return element;
}

/* Prihlásenie. Zariadenie si pamätá iba odomknutý kľúč, ktorý sa z prehliadača nedá vytiahnuť, heslo nie. */

function store(mode, action) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('ksmass69-stats', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('session');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const query = action(request.result.transaction('session', mode).objectStore('session'));
      query.onsuccess = () => { request.result.close(); resolve(query.result); };
      query.onerror = () => reject(query.error);
    };
  });
}
const session = {
  load: () => store('readonly', (box) => box.get('key')).catch(() => null),
  save: (value) => store('readwrite', (box) => box.put(value, 'key')).catch(() => null), // v súkromnom okne sa ukladanie nemusí podariť
  clear: () => store('readwrite', (box) => box.delete('key')).catch(() => null),
};

async function load(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.text();
}

$('#loading').textContent = 'Načítavam čísla…';

function show(id) {
  for (const part of ['loading', 'login', 'app']) $(`#${part}`).hidden = part !== id;
}

function showLogin(message = '') {
  show('login');
  $('.error').textContent = message;
}

$('#reveal').addEventListener('click', ({ currentTarget }) => {
  const shown = $('#password').type === 'text';
  $('#password').type = shown ? 'password' : 'text';
  currentTarget.textContent = shown ? 'Ukázať' : 'Skryť';
});

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('#submit');
  button.disabled = true;
  button.textContent = 'Overujem…';
  $('.error').textContent = '';
  try {
    const lock = await loadLock();
    const key = await unlock(lock, $('#name').value, $('#password').value);
    await session.save({ key, publicKey: lock.publicKey, until: Date.now() + REMEMBER });
    await start(key);
    $('form').reset();
  } catch (error) {
    const wrong = error.name === 'OperationError';
    $('.error').textContent = wrong ? 'Meno alebo heslo nesedí.' : 'Čísla sa nepodarilo načítať. Skontroluj pripojenie a skús to znova.';
    if (wrong) $('#password').select();
  }
  button.disabled = false;
  button.textContent = 'Prihlásiť';
});

$('#logout').addEventListener('click', async () => {
  await session.clear();
  location.reload();
});

/* Načítanie čísel. Každý mesiac má vlastný súbor, staré sa už nemenia a prehliadač si ich nechá. */

const loadLock = async () => JSON.parse(await load('key.json'));

async function loadSnapshots(key) {
  const { since } = await loadLock();
  const months = [];
  const [year, month] = since.split('-').map(Number);
  for (let at = new Date(Date.UTC(year, month - 1)); at.getTime() < Date.now() + 864e5; at.setUTCMonth(at.getUTCMonth() + 1)) months.push(at.toISOString().slice(0, 7));
  const files = await Promise.all(months.map((name) => load(`data/${name}.txt`)));
  const lines = files.filter(Boolean).flatMap((text) => text.trim().split('\n'));
  const snapshots = await Promise.all(lines.map((line) => open(key, line).catch(() => null))); // jeden poškodený riadok nesmie zhodiť celú stránku
  if (!snapshots.some(Boolean)) throw new Error('Žiadne čitateľné meranie');
  return snapshots.filter(Boolean);
}

let privateKey;
let model;
let latest;
let loadedAt = 0;
let chart;
const view = { network: 'all', period: 'all', mode: 'sum', sort: 'views', order: -1, opened: new Set(), expanded: false };

async function start(key) {
  const snapshots = await loadSnapshots(key);
  privateKey = key;
  loadedAt = Date.now();
  latest = snapshots.reduce((a, b) => (b.at > a.at ? b : a));
  model = buildModel(snapshots);
  show('app');
  chart ??= createChart($('#plot'));
  render();
}

// Karta otvorená od včera si po návrate načíta nové meranie.
document.addEventListener('visibilitychange', () => {
  if (model && !document.hidden && Date.now() - loadedAt > 6e5) start(privateKey).catch(() => null);
});

/* Vykreslenie */

function roll(element, value) {
  const from = element.value ?? 0;
  const began = performance.now();
  element.value = value;
  const tick = (now) => {
    if (element.value !== value) return;
    const t = calm.matches ? 1 : Math.min(1, Math.max(0, now - began) / 700);
    element.textContent = number(from + (value - from) * (1 - (1 - t) ** 3));
    if (t < 1) requestAnimationFrame(tick);
  };
  tick(began);
}

const bold = (text) => node('b', { textContent: text });

function trend(networks, from) {
  const { first, last } = model;
  const views = (start, end) => networks.reduce((sum, network) => sum + model.total(network, end) - model.total(network, start), 0);
  const measured = (day) => networks.every((network) => model.isMeasured(network, day));
  const length = last - from;

  if (view.period !== 'all' && measured(last) && from - length >= model.firstMeasured(networks)) {
    const before = views(from - length, from);
    const change = before ? Math.round((views(from, last) / before - 1) * 100) : null;
    if (change === 0) return [`Rovnako ako za predošlých ${length} dní.`];
    if (change !== null) return ['O ', bold(`${number(Math.abs(change))}\u00a0%`), ` ${change > 0 ? 'viac' : 'menej'} ako za predošlých ${length} dní.`];
  }
  const days = []; // posledné dva dni, z ktorých sú merania zo všetkých vybraných sietí
  for (let day = last; day > first && days.length < 2; day--) if (measured(day)) days.push(day);
  const [end, start] = days;
  if (start === undefined) return [`Meria sa od ${fullDay(model.firstMeasured(networks))}. Každé ráno pribudne ďalší deň.`];
  const gained = Math.round(views(start, end));
  const when = end - start > 1 ? `Od ${dayAndMonth(start + 1)} do ${dayAndMonth(end)}` : end === today() - 1 ? 'Včera' : dayAndMonth(end);
  const verb = gained < 0 ? noun(gained, 'ubudlo', 'ubudli', 'ubudlo') : noun(gained, 'pribudlo', 'pribudli', 'pribudlo');
  return [`${when} ${verb} `, bold(counted(Math.abs(gained), ...VIEWS)), '.'];
}

function numbers(item, networks) {
  const only = view.network === 'all' ? null : view.network;
  const blocks = [];
  const add = (name, value, note) => blocks.push(node('div', {}, node('dt', { textContent: name }), node('dd', { class: 'value', textContent: value }), note && node('dd', { class: 'note' }, ...[].concat(note))));

  const parts = [
    counted(item.likes ?? 0, 'lajk', 'lajky', 'lajkov'),
    counted(item.comments ?? 0, 'komentár', 'komentáre', 'komentárov'),
    counted(item.shares ?? 0, 'zdieľanie', 'zdieľania', 'zdieľaní'),
    item.saves !== null && counted(item.saves, 'uloženie', 'uloženia', 'uložení'),
  ].filter(Boolean);
  const enough = item.views >= MIN_VIEWS;
  add('Reakcie na 100 zhliadnutí', enough ? decimal(reactions(item)) : '–', `${parts.join(', ')}${enough ? '' : `. Pomer sa ráta od ${MIN_VIEWS} zhliadnutí.`}`);

  if (networks.includes('shorts') || networks.includes('youtube')) {
    const rated = item.rated.likes + item.rated.dislikes;
    add('Lajky a dislajky', `${number(item.rated.likes)} : ${number(item.rated.dislikes)}`, rated ? `${number(item.rated.likes / rated * 100)}\u00a0% lajkov${only ? '' : ', iba YouTube a Shorts'}` : 'Zatiaľ bez hodnotenia');
  }
  if (item.plays) add('Priemerný čas pozerania', duration(watchTime(item)), `${item.watchedShare ? `${number(item.watchedShare * 100)}\u00a0% dĺžky videa, ` : ''}spolu ${longTime(item.watched)}`);
  if (item.reach !== null) {
    const where = NETWORKS.filter((network) => item.rows.some((row) => row.post.network === network && row.reach !== null)).map((network) => WHERE[network]);
    add('Dosah', number(item.reach), `${noun(item.reach, 'človek', 'ľudia', 'ľudí')}${only ? '' : ` ${where.join(' a ')}`}, súčet za videá`);
  }
  if (item.subscribers !== null && (!only || networks.includes('shorts') || networks.includes('youtube'))) {
    add('Noví odberatelia', `${item.subscribers < 0 ? '' : '+'}${number(item.subscribers)}`, `YouTube ich má spolu ${number(latest.subscribers ?? 0)}`);
  }
  $('#numbers').replaceChildren(...blocks);
}

function details(row) {
  const { post } = row;
  if (row.views === null) {
    return node('p', { textContent: Date.now() - post.at < 2 * 864e5 ? 'Čísla prídu do 24 hodín od zverejnenia.' : 'K tomuto príspevku zatiaľ žiadne čísla neprišli.' });
  }
  const items = [
    ['Lajky', number(row.likes)],
    row.dislikes !== null && ['Dislajky', number(row.dislikes)],
    ['Komentáre', number(row.comments)],
    row.shares !== null && ['Zdieľania', number(row.shares)],
    row.saves !== null && ['Uloženia', number(row.saves)],
    row.reach !== null && ['Dosah', number(row.reach)],
    row.plays && ['Priemerný čas pozerania', `${duration(watchTime(row))}${post.length ? ` z ${duration(post.length).replace(',0', '')}` : ''}`],
    row.views >= MIN_VIEWS && ['Reakcie na 100 zhliadnutí', decimal(reactions(row))],
  ].filter(Boolean);
  return node('dl', {}, ...items.map(([name, value]) => node('div', {}, node('dt', { textContent: name }), node('dd', { textContent: value }))));
}

const widths = new Map(); // dĺžky pásikov z predošlého výberu, aby sa pri prepnutí plynule zmenili

const SORTS = {
  title: { name: 'Zverejnené', value: (row) => row.post.at },
  views: { name: 'Zhliadnutia', class: 'views', value: (row) => row.views },
  rate: { name: 'Reakcie na 100 zhliadnutí', class: 'rate', value: (row) => (row.views >= MIN_VIEWS ? reactions(row) : null) },
  time: { name: 'Priemerný čas pozerania', class: 'time', value: watchTime },
};

function videos(rows) {
  const { value } = SORTS[view.sort];
  const sorted = rows.toSorted((a, b) => {
    const [first, second] = [value(a), value(b)];
    if (first === null || second === null) return (first === null) - (second === null) || b.post.at - a.post.at;
    return (first - second) * view.order || b.post.at - a.post.at;
  });
  const most = Math.max(1, ...rows.map((row) => row.views ?? 0));
  const shown = view.expanded ? sorted : sorted.slice(0, PAGE);

  const head = Object.entries(SORTS).map(([key, sort]) => {
    const cell = node('th', { class: sort.class, scope: 'col' }, node('button', { type: 'button', textContent: sort.name, onclick() {
      view.order = view.sort === key ? -view.order : -1;
      view.sort = key;
      render({ keepChart: true });
      $(`#videos thead th:nth-child(${Object.keys(SORTS).indexOf(key) + 1}) button`).focus();
    } }));
    if (view.sort === key) cell.setAttribute('aria-sort', view.order < 0 ? 'descending' : 'ascending');
    return cell;
  });

  const bodies = shown.map((row) => {
    const { post } = row;
    const isOpen = view.opened.has(post.id);
    const button = node('button', { type: 'button', textContent: post.title });
    const bar = node('i', { class: post.network });
    const before = widths.get(post.id) ?? '0%';
    const width = `${Math.max(0, row.views ?? 0) / most * 100}%`;
    bar.style.width = width;
    if (width !== before && !calm.matches) bar.animate({ width: [before, width] }, { duration: 450, easing: 'ease-out' });
    widths.set(post.id, width);
    const rate = SORTS.rate.value(row);
    const time = watchTime(row);
    const more = node('tr', { class: 'details', hidden: !isOpen }, node('td', { colSpan: 4 }, details(row)));
    button.setAttribute('aria-expanded', isOpen);
    const toggle = () => {
      more.hidden = !more.hidden;
      button.setAttribute('aria-expanded', !more.hidden);
      if (more.hidden) view.opened.delete(post.id);
      else view.opened.add(post.id);
    };
    return node('tbody', {}, node('tr', { class: 'video', onclick: toggle },
      node('th', { scope: 'row' }, button, node('small', {}, node('i', { class: post.network }), `${NAMES[post.network]}${post.story ? ' Story' : ''}, ${dayLabel(post.born)}`, node('i', { class: 'chevron' }))),
      node('td', { class: 'views' }, row.views === null ? '–' : number(row.views), bar),
      node('td', { class: 'rate', textContent: rate === null ? '–' : decimal(rate) }),
      node('td', { class: 'time', textContent: time === null ? '–' : duration(time) }),
    ), more);
  });

  $('#videos').replaceChildren(node('thead', {}, node('tr', {}, ...head)), ...bodies);
  $('#videos-period').hidden = view.period === 'all';
  $('#videos-period').textContent = `Čísla za posledných ${view.period} dní, aj pri starších videách.`;
  $('#more').hidden = sorted.length <= PAGE;
  $('#more').textContent = view.expanded ? 'Ukázať menej' : `Ukázať všetky (${sorted.length})`;
}

function history(networks, from) {
  const { unit, groups } = groupDays(from, model.last);
  const names = networks.length > 1 ? networks : [];
  const row = (tag, cells) => node('tr', {}, ...cells.map((text, i) => node(i ? tag : 'th', { textContent: text })));
  const gain = (list, start, end) => list.reduce((sum, network) => sum + model.total(network, end) - model.total(network, start), 0);
  const rows = groups.toReversed().map((group) => {
    const gained = (list) => {
      const ready = list.filter((network) => group.from < model.lastMeasured(network));
      if (!ready.length) return '–';
      return `${ready.every((network) => model.isExact(network, group)) ? '' : 'cca '}${number(gain(ready, group.from, group.to))}`;
    };
    const isMeasured = networks.every((network) => model.isMeasured(network, group.to));
    return row('td', [
      unit === 'day' ? numericDay(group.to) : group.name,
      ...names.map((network) => gained([network])),
      gained(networks),
      `${isMeasured ? '' : 'cca '}${number(gain(networks, from, group.to))}`,
    ]);
  });
  const heading = [{ day: 'Deň', week: 'Týždeň', month: 'Mesiac' }[unit], ...names.map((network) => NAMES[network]), 'Pribudlo', 'Súčet'];
  $('#history table').replaceChildren(node('thead', {}, row('th', heading)), node('tbody', {}, ...rows));
}

function render({ keepChart = false } = {}) {
  const { first, last } = model;
  const networks = view.network === 'all' ? NETWORKS : [view.network];
  const from = view.period === 'all' ? first : Math.max(first, last - Number(view.period));
  const sum = model.window(networks, from, last);
  // Pomer lajkov a dislajkov iba z videí, pri ktorých sieť dáva oboje. Keď ľudia hodnotenie zrušia, prírastok môže byť aj záporný.
  const rated = (metric) => Math.max(0, sum.rows.reduce((total, row) => total + (row.dislikes === null ? 0 : row[metric]), 0));
  sum.rated = { likes: rated('likes'), dislikes: rated('dislikes') };

  videos(sum.rows);
  if (keepChart) return;

  roll($('#total'), Math.round(sum.views ?? 0));
  $('#scope').textContent = `${noun(sum.views ?? 0, ...VIEWS)} ${WHERE[view.network]}${view.period === 'all' ? '' : ` za posledných ${view.period} dní`}`;
  $('#trend').replaceChildren(...trend(networks, from));
  for (const input of document.querySelectorAll('#network input')) {
    const own = input.value === 'all' ? NETWORKS : [input.value];
    roll($('b', input.nextElementSibling), Math.round(own.reduce((total, network) => total + model.total(network, last) - model.total(network, from), 0)));
  }
  numbers(sum, networks);

  $('#mode [value=days] + span').textContent = { day: 'Po dňoch', week: 'Po týždňoch', month: 'Po mesiacoch' }[groupDays(from, last).unit];
  $('#plot').hidden = view.mode === 'table';
  $('#history').hidden = view.mode !== 'table';
  $('#plot').setAttribute('aria-label', `Zhliadnutia ${WHERE[view.network]}, šípkami vľavo a vpravo prejdeš jednotlivé dni`);
  $('#hint').hidden = true;
  if (view.mode === 'table') history(networks, from);
  else $('#hint').hidden = !chart.show({ model, networks, from, to: last, mode: view.mode });

  $('#stale').hidden = Date.now() - latest.at < 36 * 36e5;
  $('#stale').textContent = `Posledné meranie je z ${moment(latest.at)}. Denné obnovenie odvtedy neprebehlo.`;
  $('#freshness').textContent = `Posledné meranie ${moment(latest.at)}. Instagram a TikTok dávajú nové čísla raz denne, čas pozerania a zdieľania z YouTube prichádzajú s dvoj- až trojdňovým oneskorením.`;
}

for (const name of ['network', 'period', 'mode']) {
  $(`#${name}`).addEventListener('change', ({ target }) => {
    view[name] = target.value;
    if (name === 'network') view.expanded = false;
    render();
  });
}
$('#more').addEventListener('click', () => {
  view.expanded = !view.expanded;
  render({ keepChart: true });
});

/* Štart */

try {
  const [saved, lock] = await Promise.all([session.load(), loadLock()]);
  if (saved && saved.until > Date.now() && saved.publicKey === lock.publicKey) await start(saved.key);
  else showLogin();
} catch {
  showLogin('Čísla sa nepodarilo načítať. Skontroluj pripojenie a obnov stránku.');
}
