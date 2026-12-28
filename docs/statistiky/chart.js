import { NETWORKS } from './model.js';
import { NAMES, axisNumber, day as dayLabel, fullDay, monthOf, monthTick, number, numericDay } from './format.js';

const DURATION = 450;
const INTRO = 1100;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const ease = (t) => 1 - (1 - t) ** 3;
const svgNode = (name) => document.createElementNS('http://www.w3.org/2000/svg', name);

// Zaokrúhlená os s tromi až piatimi čiarami
function scale(max) {
  const rough = Math.max(max, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * power).find((value) => value >= rough && Number.isInteger(value));
  return { step, top: Math.max(1, Math.ceil(max / step)) * step };
}

// Stĺpce sú po dňoch, pri dlhšom období po týždňoch a potom po mesiacoch, aby ich nebolo priveľa.
export function groupDays(from, to) {
  const span = to - from;
  const unit = span <= 45 ? 'day' : span <= 320 ? 'week' : 'month';
  const key = {
    day: (day) => day,
    week: (day) => Math.floor((day + 3) / 7), // 1. 1. 1970 bol štvrtok
    month: (day) => new Date(day * 864e5).toISOString().slice(0, 7),
  }[unit];
  const groups = [];
  for (let day = from + 1; day <= to; day++) {
    if (groups.at(-1)?.key === key(day)) groups.at(-1).to = day;
    else groups.push({ key: key(day), from: day - 1, to: day });
  }
  for (const group of groups) {
    group.name = { day: fullDay(group.to), week: `${dayLabel(group.from + 1)} až ${numericDay(group.to)}`, month: monthOf(group.to) }[unit];
  }
  return { unit, groups };
}

export function createChart(plot) {
  const svg = svgNode('svg');
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('role', 'status');
  tip.hidden = true;
  plot.append(svg, tip);

  let view; // čo má byť vidieť
  let state; // čo je práve nakreslené, počas prechodu medzihodnoty
  let frame;
  let active = null;
  let size = { width: 0, height: 0 };

  const margin = { top: 26, right: 10, bottom: 30, left: 56 };
  const inner = () => ({ width: size.width - margin.left - margin.right, height: size.height - margin.top - margin.bottom });
  const x = (day) => margin.left + ((day - state.from) / (state.to - state.from)) * inner().width;
  const slot = () => inner().width / view.groups.length;
  const center = (index) => margin.left + (index + 0.5) * slot();
  const y = (value) => margin.top + (1 - value / state.top) * inner().height;

  function target() {
    const { model, networks, from, to, mode } = view;
    const goal = { from, to, sum: mode === 'sum' ? 1 : 0, days: mode === 'days' ? 1 : 0, wash: networks.length === 1 ? 1 : 0, reveal: 1 };
    for (const network of NETWORKS) {
      goal[network] = networks.includes(network) ? 1 : 0;
      goal[`${network}Base`] = model.total(network, from);
    }
    const max = mode === 'sum'
      ? Math.max(...networks.map((network) => model.total(network, to) - model.total(network, from)))
      : Math.max(...view.groups.map((group) => networks.reduce((sum, network) => sum + gain(network, group), 0)));
    const { step, top } = scale(max);
    goal.top = top;
    view.step = step;
    return goal;
  }

  const end = (network) => Math.min(view.to, view.model.lastMeasured(network));
  const gain = (network, group) => Math.max(0, view.model.total(network, group.to) - view.model.total(network, group.from));

  function line(network) {
    const { model } = view;
    const points = [];
    for (let day = Math.max(model.first, Math.floor(state.from)); day <= Math.min(end(network), Math.ceil(state.to)); day++) {
      points.push([x(day).toFixed(1), y(model.total(network, day) - state[`${network}Base`]).toFixed(1)]);
    }
    return points;
  }

  function grid() {
    const { width } = size;
    let out = '';
    for (let value = 0; value <= state.top * 1.001; value += view.step) {
      out += `<line class="${value ? 'grid' : 'axis'}" x1="${margin.left}" x2="${width - margin.right}" y1="${y(value)}" y2="${y(value)}"/>`;
      out += `<text class="tick" x="${margin.left - 10}" y="${y(value) + 4.5}" text-anchor="end">${axisNumber(value, state.top)}</text>`;
    }
    return out;
  }

  function dates() {
    const monthly = view.mode === 'days' ? view.unit === 'month' : view.to - view.from > 92;
    const name = monthly ? monthTick : dayLabel;
    const marks = view.mode === 'days'
      ? view.groups.map((group, index) => ({ at: center(index), label: name(group.from + 1) }))
      : Array.from({ length: view.to - view.from }, (_, i) => view.from + 1 + i)
        .filter((day) => !monthly || new Date(day * 864e5).getUTCDate() === 1)
        .map((day) => ({ at: x(day), label: name(day) }));
    const step = Math.ceil(marks.length / Math.max(1, Math.floor(inner().width / (monthly ? 44 : 72))));
    let out = '';
    for (let i = marks.length - 1; i >= 0; i -= step) {
      const { at, label } = marks[i];
      if (at < margin.left - 1) continue;
      const end = at > size.width - margin.right - 18;
      out += `<text class="tick" x="${end ? size.width - margin.right : at}" y="${size.height - 8}" text-anchor="${end ? 'end' : 'middle'}">${label}</text>`;
    }
    return out;
  }

  function lines() {
    let out = '';
    const ends = [];
    for (const network of NETWORKS) {
      const strength = state[network] * state.sum;
      if (strength < 0.01) continue;
      const points = line(network);
      if (!points.length) continue;
      const path = `M${points.join('L')}`;
      const washed = strength * state.wash * 0.12;
      if (washed > 0.005) out += `<path class="wash ${network}" d="${path}V${y(0)}H${points[0][0]}Z" opacity="${washed}"/>`;
      out += `<path class="line ${network}" d="${path}" opacity="${strength}"/>`;
      for (let day = view.from + 1; day <= end(network); day++) {
        const isEnd = day === end(network);
        if (!isEnd && (view.to - view.from > 14 || !view.model.isMeasured(network, day))) continue;
        const height = y(view.model.total(network, day) - state[`${network}Base`]);
        out += `<circle class="dot ${network}" cx="${x(day)}" cy="${height}" r="${isEnd ? 5 : 4}" opacity="${strength}"/>`;
        if (isEnd) ends.push({ network, left: x(day), height, strength });
      }
    }
    return { out, ends };
  }

  // Výška čiary aj medzi dňami. Za jej koncom nie je nič.
  function heightAt(network, left) {
    const at = state.from + ((left - margin.left) / inner().width) * (state.to - state.from);
    if (at < state.from || at > end(network)) return null;
    const [before, after] = [Math.floor(at), Math.ceil(at)].map((day) => y(view.model.total(network, day) - state[`${network}Base`]));
    return before + (after - before) * (at - Math.floor(at));
  }

  // Čiary, ktoré končia tesne pri sebe, dostanú jeden spoločný popis. Popis, ktorým by prechádzala cudzia čiara,
  // sa vynechá, lebo by vyzeral ako jej. Názvy s farbami sú vždy aj v tlačidlách pod grafom.
  function names(ends) {
    if (view.networks.length < 2) return '';
    const shown = ends.filter(({ strength }) => strength > 0.5).sort((a, b) => a.height - b.height);
    const labels = [];
    for (const { network, left, height } of shown) {
      const near = labels.find((label) => height - label.low < 36 && Math.abs(left - label.left) < 100);
      if (near) near.networks.push(network);
      else labels.push({ left, height, networks: [network] });
      (near ?? labels.at(-1)).low = height;
    }
    return labels.map(({ left, height, networks }) => {
      const text = networks.map((network) => NAMES[network]).join(', ');
      const across = [0, 0.25, 0.5, 0.75, 1].map((share) => left - share * text.length * 7);
      const crossed = shown.some(({ network }) => !networks.includes(network) && across.filter((at) => {
        const other = heightAt(network, at);
        return other !== null && other > height - 32 && other < height;
      }).length > 1);
      return crossed ? '' : `<text class="name" x="${left}" y="${height - 13}" text-anchor="end" opacity="${state.sum}">${text}</text>`;
    }).join('');
  }

  function columns() {
    if (state.days < 0.01) return '';
    const width = Math.min(24, Math.max(2, slot() * 0.68));
    let out = active === null ? '' : `<rect class="band" x="${center(active) - slot() / 2}" y="${margin.top - 8}" width="${slot()}" height="${inner().height + 8}"/>`;
    view.groups.forEach((group, index) => {
      const left = center(index) - width / 2;
      const parts = NETWORKS.map((network) => ({ network, value: gain(network, group) * state[network] * state.days })).filter(({ value }) => (value / state.top) * inner().height >= 1);
      let sum = 0;
      parts.forEach(({ network, value }, i) => {
        const bottom = y(sum) - (i ? 2 : 0);
        sum += value;
        const top = Math.min(y(sum), bottom - 1);
        const radius = i === parts.length - 1 ? Math.min(4, width / 2, bottom - top) : 0;
        const guess = view.model.isExact(network, group) ? '' : ' guess';
        out += `<path class="column ${network}${guess}" d="M${left} ${bottom}V${top + radius}q0 ${-radius} ${radius} ${-radius}h${width - 2 * radius}q${radius} 0 ${radius} ${radius}V${bottom}Z"/>`;
      });
    });
    return out;
  }

  function cursor() {
    if (active === null || view.mode !== 'sum') return '';
    const day = view.from + 1 + active;
    let out = `<line class="cursor" x1="${x(day)}" x2="${x(day)}" y1="${margin.top - 8}" y2="${y(0)}"/>`;
    for (const network of view.networks.filter((name) => day <= end(name))) {
      out += `<circle class="dot ${network}" cx="${x(day)}" cy="${y(view.model.total(network, day) - state[`${network}Base`])}" r="5"/>`;
    }
    return out;
  }

  // Do SVG idú iba čísla a názvy sietí z kódu, nikdy texty z videí.
  function draw() {
    if (!view || !size.width) return;
    const { out, ends } = lines();
    const shown = margin.left - 8 + (inner().width + 18) * state.reveal;
    svg.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`);
    svg.innerHTML = `<defs><clipPath id="shown"><rect x="${margin.left - 8}" y="0" width="${Math.max(0, shown - margin.left + 8)}" height="${size.height}"/></clipPath></defs>
      ${grid()}${dates()}<g clip-path="url(#shown)">${columns()}${out}${cursor()}</g>${state.reveal > 0.98 ? names(ends) : ''}`;
  }

  function animate(goal, length) {
    cancelAnimationFrame(frame);
    const start = { ...state };
    const began = performance.now();
    const tick = (now) => {
      const t = calm.matches ? 1 : Math.min(1, Math.max(0, now - began) / length);
      for (const key of Object.keys(goal)) state[key] = start[key] + (goal[key] - start[key]) * ease(t);
      if (t === 1) state = { ...goal };
      draw();
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    tick(began);
  }

  function point(index) {
    active = index;
    tip.hidden = index === null;
    if (index !== null) {
      const { mode, model, networks, from } = view;
      const group = mode === 'sum' ? { from, to: from + 1 + index } : view.groups[index];
      // Sieť, ktorá v tento deň ešte nemá meranie, sa vynechá aj so súčtom.
      const ready = networks.filter((network) => (mode === 'sum' ? group.to <= end(network) : group.from < end(network)));
      const values = ready.map((network) => ({ network, value: mode === 'sum' ? model.total(network, group.to) - model.total(network, from) : gain(network, group) }));
      const about = (list) => (list.every((network) => (mode === 'sum' ? model.isMeasured(network, group.to) : model.isExact(network, group))) ? '' : 'cca ');

      const heading = document.createElement('p');
      heading.textContent = mode === 'sum' ? fullDay(group.to) : group.name;
      const rows = values.toSorted((a, b) => b.value - a.value).map(({ network, value }) => {
        const row = document.createElement('p');
        const swatch = document.createElement('i');
        swatch.className = network;
        const strong = document.createElement('b');
        strong.textContent = about([network]) + number(value);
        row.append(swatch, strong, ` ${NAMES[network]}`);
        return row;
      });
      if (networks.length > 1 && ready.length === networks.length) {
        const total = document.createElement('p');
        const strong = document.createElement('b');
        strong.textContent = about(networks) + number(values.reduce((sum, { value }) => sum + value, 0));
        total.append(document.createElement('i'), strong, ' spolu');
        rows.unshift(total);
      }
      tip.replaceChildren(heading, ...rows);
      const at = mode === 'sum' ? x(group.to) : center(index);
      const room = at + 18 + tip.offsetWidth <= size.width;
      tip.style.left = `${room ? at + 18 : Math.max(0, at - 18 - tip.offsetWidth)}px`;
    }
    draw();
  }

  const count = () => (view.mode === 'sum' ? view.to - view.from : view.groups.length);

  const move = (index) => point(Math.min(count() - 1, Math.max(0, index)));
  const follow = (event) => {
    const share = (event.clientX - plot.getBoundingClientRect().left - margin.left) / inner().width * count();
    move(view.mode === 'sum' ? Math.round(share) - 1 : Math.floor(share));
  };
  plot.addEventListener('pointermove', follow);
  plot.addEventListener('pointerdown', follow);
  plot.addEventListener('pointercancel', () => point(null));
  // Po ťuknutí prstom okienko zostane, kým neťukneš inam.
  plot.addEventListener('pointerleave', ({ pointerType }) => { if (pointerType === 'mouse') point(null); });
  document.addEventListener('pointerdown', ({ target }) => { if (active !== null && !plot.contains(target)) point(null); });
  plot.addEventListener('blur', () => point(null));
  plot.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (event.key === 'Escape') point(null);
    if (!step) return;
    event.preventDefault();
    move(active === null ? count() - 1 : active + step);
  });

  new ResizeObserver(() => {
    size = { width: plot.clientWidth, height: plot.clientHeight };
    draw();
  }).observe(plot);

  return {
    // Vráti, či sú vo výbere stĺpce, ktoré sú iba odhad.
    show(next) {
      const isFirst = !view;
      view = { ...next, ...groupDays(next.from, next.to) };
      active = null;
      tip.hidden = true;
      const goal = target();
      if (isFirst) state = { ...goal, reveal: 0 };
      animate(goal, isFirst ? INTRO : DURATION);
      return view.mode === 'days' && view.groups.some((group) => view.networks.some((network) => gain(network, group) >= 1 && !view.model.isExact(network, group)));
    },
  };
}
