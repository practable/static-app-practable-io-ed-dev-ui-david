import {paintScene, paintPortrait} from './art.js';

const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const dialogContent = document.querySelector('#dialog-content');
const saveKey = 'seismic-protocol-v1';
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[char]);
const load = async name => {
  const response = await fetch('./' + name + '.json');
  if (!response.ok) throw new Error('Could not load ' + name + '.json');
  return (await response.json())[name];
};

try {
  const [scenario, roles, events, documents, scores] = await Promise.all(
    ['scenario','roles','events','documents','scores'].map(load)
  );
  run({scenario, roles, events, documents, scores});
} catch (error) {
  app.textContent = error.message + '. Serve this directory over HTTP to play.';
}

function run({scenario, roles, events, documents, scores}) {
  let selected;
  let state;
  let saved;
  let fileRequest = 0;
  try { saved = JSON.parse(localStorage.getItem(saveKey)); } catch {}
  if (!roles.some(role => role.roleId === saved?.role)) saved = null;

  const rounds = events.slice(0, scenario.scenarioRoundsToPlay);
  const scoreMap = Object.fromEntries(scores.map(s => [s.scoreId, s]));
  const role = () => roles.find(r => r.roleId === (state?.role ?? selected));
  const event = () => rounds[state.round];
  const matched = () => event().weighted_towards.includes(role().skill);
  const skillName = r => r.skill.replace(/[A-Z]/g, char => ' ' + char.toLowerCase());
  const clamp = value => Math.min(100, Math.max(0, value));
  const conditionsMet = conditions => Object.entries(conditions).every(([id, rule]) =>
    rule.greaterThan ? state.scores[id] > rule.value : state.scores[id] < rule.value
  );

  function persist() {
    try { localStorage.setItem(saveKey, JSON.stringify(state)); } catch {}
  }

  function show(title, body) {
    fileRequest++;
    dialogContent.innerHTML = '<h2>' + esc(title) + '</h2>' + body;
    if (!dialog.open) dialog.showModal();
  }

  function landing() {
    const current = role();
    const words = scenario.scenarioName.trim().split(/\s+/);
    const title = esc(words.shift()) + '<br><em>' + esc(words.join(' ')) + '</em>';
    app.innerHTML = `
      <section class="hero"><canvas aria-hidden="true"></canvas><div class="hero-copy">
        <p class="eyebrow">/// EMERGENCY BROADCAST</p><h1>${title}</h1>
        <p class="sub">Six experts. One command center. The city’s fate is in your hands.</p>
        <button class="secondary skip" data-action="intro">Read mission briefing ↗</button>
      </div></section>
      <div class="section-head"><h2>Select your role</h2><span class="tag">${roles.length} AVAILABLE SPECIALISTS</span></div>
      <div class="roster">${roles.map((r,i) => `
        <button class="role" data-action="select" data-index="${i}" aria-pressed="${current===r}">
          <canvas aria-hidden="true"></canvas><span><span class="tag">${esc(skillName(r))}</span>
          <strong>${esc(r.roleTitle)}</strong><small>${esc(r.roleDescription)}</small></span>
        </button>`).join('')}</div>
      <section class="dock"><p class="sub">${current ? esc(current.brief) : 'Choose a specialist to review their assignment and deploy.'}</p>
      <div class="actions">${current ? '<button class="secondary" data-action="dossier">Dossier</button>' : ''}
      ${saved ? '<button class="secondary" data-action="resume">Resume</button>' : ''}
      <button class="primary" data-action="start" ${current ? '' : 'disabled'}>Deploy →</button></div></section>`;
    paintScene(app.querySelector('.hero canvas'));
    app.querySelectorAll('.role canvas').forEach((canvas,i) => paintPortrait(canvas,roles[i],i));
  }

  function telemetry() {
    return `<section class="panel"><p class="eyebrow">/// CITY TELEMETRY</p>
      ${scores.map(s => `<div class="metric" title="${esc(s.scoreDescription)}"><label><span>${esc(s.scoreTitle)}</span>
      <strong>${state.scores[s.scoreId]}%</strong></label><div class="meter"><span style="width:${state.scores[s.scoreId]}%;background:${/^#[0-9a-f]{6}$/i.test(s.barColor) ? s.barColor : 'var(--lime)'}"></span></div></div>`).join('')}</section>`;
  }

  function files(eventIds) {
    const available = documents.filter(doc =>
      doc.eventId.some(id => eventIds.includes(id)) &&
      (!doc.hidden || doc.eventId.some(id => state.unlocked.includes(id)))
    );
    return available.length ? available.map(doc => `<button class="secondary file" data-action="file"
      data-index="${documents.indexOf(doc)}">${esc(doc.documentTitle)} ↗</button>`).join('') : '<p class="sub">No files available.</p>';
  }

  function play() {
    if (state.round >= rounds.length) { debrief(); return; }
    const e = event();
    const r = role();
    const last = state.resolved ? state.history.at(-1) : null;
    const skillAvailable = matched() && state.used < scenario.scenarioMaxSkillActivations && !last;
    app.innerHTML = `<div class="game"><div class="stack">
      <section class="hero"><canvas aria-hidden="true"></canvas><div class="hero-copy">
        <p class="eyebrow">/// INCIDENT ${state.round+1} / ${rounds.length}</p><h1>${esc(e.eventName)}</h1>
      </div></section>
      <section class="panel"><h2>Incident briefing</h2><p>${esc(e.eventDescription)}</p></section>
      <section class="panel">${last ? `<h2>${esc(last.title)}</h2><p>${esc(last.outcome)}</p>
        <p class="sub">${Object.entries(last.changes).map(([id,value]) => esc(scoreMap[id].scoreTitle) + ' ' + (value>=0?'+':'') + value).join(' · ')}</p>
        <button class="primary skip" data-action="next">${state.round+1===rounds.length?'View debrief':'Next incident'} →</button>` :
        `<h2>Choose a response</h2>${e.decisions.map((d,i) =>
          `<button class="secondary choice" data-action="choose" data-index="${i}">[${i+1}] ${esc(d.decisionTitle)}<span>${esc(d.decisionDescription)}</span></button>`).join('')}`}</section>
      </div><aside class="stack">${telemetry()}
      <section class="panel"><p class="eyebrow">/// PERSONNEL</p><h3>${esc(r.roleTitle)}</h3>
      <p class="sub">${esc(skillName(r))} · ${scenario.scenarioMaxSkillActivations-state.used} activation remaining</p>
      <button class="secondary skip" data-action="skill" ${skillAvailable?'':'disabled'}>Activate skill</button>
      <p class="sub skip">${state.armed ? 'Intervention armed. Decision impacts are available in the response details.' :
        'At the incident matching your specialty, preview the score effects and apply a 5-point adjustment to each role priority.'}</p>
      <button class="secondary skip" data-action="dossier">Role dossier</button></section>
      <section class="panel"><p class="eyebrow">/// INCIDENT FILES</p>${files([e.eventId])}
      <button class="secondary skip" data-action="archive">Open archive</button></section>
      <div class="actions"><button class="secondary" data-action="log">Decision log</button><button class="secondary" data-action="home">Main menu</button></div></aside></div>`;
    paintScene(app.querySelector('canvas'),state.round);
  }

  function effects(decision) {
    const changes = {...decision.decisionEffect};
    if (state.armed) {
      const r = role();
      if (r.favours) changes[r.favours] = (changes[r.favours] ?? 0) + 5;
      if (r.against) changes[r.against] = (changes[r.against] ?? 0) - 5;
    }
    const limit = scenario.scenarioMaxScoreEffectPerRound;
    return Object.fromEntries(Object.entries(changes).map(([id,value]) => {
      const before = state.scores[id];
      return [id,clamp(before + Math.max(-limit,Math.min(limit,value))) - before];
    }));
  }

  function debrief() {
    const r = role();
    const win = conditionsMet(scenario.scenarioWinConditions);
    const ending = conditionsMet(r.end_conditions.ruin) ? 'ruin' : conditionsMet(r.end_conditions.win) ? 'win' : 'lose';
    app.innerHTML = `<div class="game"><div class="stack"><section class="panel">
      <p class="eyebrow">/// MISSION DEBRIEF</p><h1>${win?'City secured':'Mission failed'}</h1>
      <p class="outcome">${esc(win?scenario.scenarioWinDescription:scenario.scenarioLoseDescription)}</p>
      <h2>${esc(r.roleTitle)}</h2><p>${esc(r.end_descriptions[ending])}</p>
      <div class="actions"><button class="primary" data-action="home">Return to role selection →</button>
      <button class="secondary" data-action="archive">Archive</button></div></section>
      <section class="panel"><h2>Decision log</h2>${log()}</section></div><aside>${telemetry()}</aside></div>`;
  }

  function log() {
    return state.history.length ? '<ol class="log">' + state.history.map(item =>
      `<li><strong>${esc(item.event)} · ${esc(item.title)}</strong><br>${esc(item.outcome)}</li>`).join('') +
      '</ol>' : '<p class="sub">No decisions recorded.</p>';
  }

  async function openFile(doc) {
    show(doc.documentTitle,`<p>${esc(doc.documentDescription)}</p><p class="sub" id="file-status">Checking original file…</p>`);
    const request = fileRequest;
    const url = new URL('.' + doc.filePath, location.href);
    try {
      const response = await fetch(url, {method:'HEAD'});
      if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) throw new Error();
      if (request === fileRequest && dialog.open) {
        const status = document.querySelector('#file-status');
        const link = document.createElement('a');
        link.href=url; link.target='_blank'; link.rel='noopener';
        link.textContent='Open PDF ↗';
        status.replaceChildren(link);
      }
    } catch {
      if (request === fileRequest && dialog.open) document.querySelector('#file-status').textContent =
        'PDF unavailable in this workspace (' + doc.filePath + ').';
    }
  }

  document.addEventListener('click', click => {
    const button = click.target.closest('[data-action]');
    if (!button) return;
    const index = Number(button.dataset.index);
    switch (button.dataset.action) {
      case 'intro': show('Mission briefing','<p>'+esc(scenario.scenarioIntroduction)+'</p>'); break;
      case 'select':
        selected=roles[index].roleId; landing();
        app.querySelectorAll('.role')[index].focus(); break;
      case 'dossier': {
        const r=role();
        show(r.roleTitle, `<p>${esc(r.brief)}</p><h3>Pressures</h3><ul>${r.pressures.map(p=>'<li>'+esc(p)+'</li>').join('')}</ul>`);
        break;
      }
      case 'start':
        state={role:selected,round:0,used:0,armed:false,resolved:false,unlocked:[],history:[],
          scores:Object.fromEntries(scores.map(s=>[s.scoreId,s.scoreValue]))};
        persist(); play(); window.scrollTo(0,0); break;
      case 'resume': state=saved; play(); window.scrollTo(0,0); break;
      case 'home': saved=state; state=null; landing(); window.scrollTo(0,0); break;
      case 'skill':
        state.used++; state.armed=true; state.unlocked.push(event().eventId);
        persist(); play(); break;
      case 'archive':
        show('Document archive',files(rounds.slice(0,state.round+1).map(e=>e.eventId))); break;
      case 'file': openFile(documents[index]); break;
      case 'log': show('Decision log',log()); break;
      case 'choose': {
        const d=event().decisions[index];
        const preview=state.armed ? '<ul>'+Object.entries(effects(d)).map(([id,value]) =>
          '<li>'+esc(scoreMap[id].scoreTitle)+': '+(value>=0?'+':'')+value+'</li>').join('')+'</ul>' : '';
        show(d.decisionTitle, '<p>'+esc(d.decisionDescription)+'</p>'+preview+
          `<button class="primary" data-action="commit" data-index="${index}">Confirm response →</button>`);
        break;
      }
      case 'commit': {
        if(state.resolved) break;
        const e=event(), d=e.decisions[index], changes=effects(d);
        for(const [id,value] of Object.entries(changes)) state.scores[id]+=value;
        state.history.push({event:e.eventName,title:d.decisionTitle,outcome:d.decisionOutcome,changes});
        state.resolved=true; state.armed=false;
        dialog.close(); persist(); play(); app.querySelector('[data-action="next"]').focus(); break;
      }
      case 'next': state.round++; state.resolved=false; persist(); play(); window.scrollTo(0,0); break;
    }
  });

  landing();
}
