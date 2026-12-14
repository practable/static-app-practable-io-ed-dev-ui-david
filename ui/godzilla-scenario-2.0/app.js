import {allocationCapacity} from './triage.js';
import {contactRoute, prompts, recordExchange} from './radio.js?v=6.7';
import {wavePlot} from './wave.js';
import {initial, change, evaluate, render} from './puzzles.js?v=6.9';
import {paintScene, paintPortrait, paintDamage} from './art.js';

const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const dialogContent = document.querySelector('#dialog-content');
const saveKey = 'seismic-protocol-v6';
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[char]);
const load = async name => {
  const response = await fetch('./' + name + '.json', {cache:'no-cache'});
  if (!response.ok) throw new Error('Could not load ' + name + '.json');
  const data = await response.json();
  return data[name] ?? data;
};

try {
  const [scenario, roles, events, documents, scores, challenges, comms] = await Promise.all(
    ['scenario','roles','events','documents','scores','challenges','comms'].map(load)
  );
  run({scenario, roles, events, documents, scores, challenges, comms});
} catch (error) {
  app.textContent = error.message + '. Serve this directory over HTTP to play.';
}

function run({scenario, roles, events, documents, scores, challenges, comms}) {
  let selected;
  let state;
  let saved;
  let verified;
  let radioRecipient = '';
  try { saved = JSON.parse(localStorage.getItem(saveKey)); } catch {}
  if (!roles.some(role => role.roleId === saved?.role)) saved = null;

  const rounds = events.slice(0, scenario.scenarioRoundsToPlay);
  const scoreMap = Object.fromEntries(scores.map(s => [s.scoreId, s]));
  const role = () => roles.find(r => r.roleId === (state?.role ?? selected));
  const event = () => rounds[state.round];
  const skillName = r => r.accessTitle;
  const clamp = value => Math.min(100, Math.max(0, value));
  const conditionsMet = conditions => Object.entries(conditions).every(([id, rule]) =>
    rule.greaterThan ? state.scores[id] > rule.value : state.scores[id] < rule.value
  );

  function persist() {
    try { localStorage.setItem(saveKey, JSON.stringify(state)); } catch {}
  }

  function show(title, body) {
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

  function availableFiles(eventIds) {
    return documents.filter(doc => doc.eventId.some(id => eventIds.includes(id)) &&
      state.downloads?.includes(doc.documentId) && (!doc.roles || doc.roles.includes(role().roleId)));
  }

  function documentLabel(doc) {
    return esc(doc.documentTitle) + (doc.roles ? ' [PRIVATE]' : '');
  }

  function files(eventIds) {
    const available = availableFiles(eventIds);
    return available.length ? available.map(doc => `<button class="secondary file" data-action="file"
      data-index="${documents.indexOf(doc)}">${documentLabel(doc)} ↗</button>`).join('') : '<p class="sub">No files received.</p>';
  }

  const visitedEventIds = () => rounds.slice(0,state.round+1).map(e=>e.eventId);

  const exchanges = id => state.radio?.[id] ?? [];
  const roleTitle = id => roles.find(r=>r.roleId===id)?.roleTitle ?? id;

  function routeLabel(route) {
    if (!route) return 'No route on this incident';
    if (route.kind==='relay') return 'Relay via ' + roleTitle(route.via);
    if (route.kind==='backchannel') return 'Press backchannel';
    if (route.kind==='notes') return 'Personal notes';
    return 'Direct channel';
  }

  function transcript(items) {
    return items.map(item=>`<article class="exchange">
      <div class="message-out"><span class="message-meta">You → ${esc(roleTitle(item.recipient))}</span>
        <p class="message-bubble">${esc(item.question)}</p></div>
      <div class="message-in"><h3 class="message-meta" tabindex="-1">${esc(roleTitle(item.recipient))}</h3>
        <span class="message-route">${esc(routeLabel(item.route))}</span>
        <p class="message-bubble">${esc(item.reply)}</p>
        ${item.files?.length ? `<div class="radio-attachments">${item.files.map(id=>{
          const index = documents.findIndex(doc=>doc.documentId===id);
          const downloaded = state.downloads?.includes(id);
          return `<button class="chat-attachment" data-action="download" data-index="${index}" ${downloaded?'disabled':''}>
            <span>${documentLabel(documents[index])}</span><small>${downloaded?'✓ In document archive':'↓ Download to archive'}</small>
          </button>`;
        }).join('')}</div>` : ''}
      </div>
    </article>`).join('');
  }

  function radioPanel(e) {
    const messages = exchanges(e.eventId);
    const remaining = Math.max(0,scenario.scenarioMaxMessagesToSend - messages.filter(item=>item.promptId).length);
    const choices = prompts(comms,e.eventId,role().roleId,radioRecipient);
    return `<div class="phone-header"><div><p class="tag">COMMAND NETWORK</p><h2>Messages</h2></div>
        <span class="phone-status" aria-label="Command network online">●</span></div>
      <div class="transcript" aria-label="Current incident transcript" aria-live="polite">
        ${messages.length ? transcript(messages) : '<p class="sub">Choose a contact to start a conversation.</p>'}
      </div>
      <div class="radio-compose">
        <p class="tag">${state.resolved?'INCIDENT CLOSED':remaining+' / '+scenario.scenarioMaxMessagesToSend+' MESSAGES LEFT'}</p>
        ${remaining && !state.resolved ? `<label>Contact<select id="radio-contact"><option value="">Select a contact…</option>
          ${roles.map(r=>{
            const route=contactRoute(comms,e.eventId,role().roleId,r.roleId);
            return `<option value="${esc(r.roleId)}" ${radioRecipient===r.roleId?'selected':''} ${route?'':'disabled'}>
              ${esc(r.roleTitle)} · ${esc(routeLabel(route))}
            </option>`;
          }).join('')}
        </select></label>
        ${choices.length ? `<div class="message-options" aria-label="Messages to send">${choices.map(prompt=>{
          const sent=messages.some(item=>item.recipient===radioRecipient&&item.promptId===prompt.id);
          return `<button class="message-bubble message-option" data-action="radio-send" data-prompt="${prompt.id}" ${sent?'disabled':''}>
            ${esc(prompt.question)} <span aria-hidden="true">${sent?'✓':'↗'}</span>
          </button>`;
        }).join('')}</div>` : ''}` : ''}
      </div>
      ${radioHistory(state.round)}
    `;
  }

  function refreshRadio(focus) {
    const panel = document.querySelector('#command-radio');
    panel.innerHTML = radioPanel(event());
    if (focus==='contact') panel.querySelector('#radio-contact')?.focus();
    if (focus==='message') {
      const last = panel.querySelector('.transcript .exchange:last-child h3');
      last?.focus({preventScroll:true});
      const transcript = panel.querySelector('.transcript');
      transcript.scrollTop=transcript.scrollHeight;
    }
  }

  function radioHistory(count) {
    const past = rounds.slice(0,count).filter(round=>exchanges(round.eventId).length);
    return past.length ? `<section class="incident-files"><h3>Earlier transcripts</h3>${past.map(round=>
      `<details class="incident-file"><summary>${esc(round.eventName)}</summary>${transcript(exchanges(round.eventId))}</details>`
    ).join('')}</section>` : '';
  }

  function sendRadio(prompt) {
    if (state.resolved) return;
    const e = event();
    const items = exchanges(e.eventId);
    const exchange = recordExchange(comms,e.eventId,role().roleId,radioRecipient,prompt,items,scenario.scenarioMaxMessagesToSend);
    if (!exchange) return;
    if (exchange.route.kind==='notes' && exchange.promptId==='briefing') {
      exchange.files = [...exchange.files,...documents.filter(doc =>
        doc.eventId.includes(e.eventId) && doc.roles?.includes(role().roleId)
      ).map(doc=>doc.documentId)];
    }
    state.radio ??= {};
    state.radio[e.eventId] = [...items,exchange];
    persist();
    refreshRadio('message');
    document.querySelector('#challenge-feedback')?.replaceChildren();
  }

  function downloadFile(index) {
    const doc=documents[index];
    const offered = doc && visitedEventIds().some(id =>
      exchanges(id).some(item=>item.files?.includes(doc.documentId)));
    if (!offered || state.downloads?.includes(doc.documentId)) return;
    state.downloads ??= [];
    state.downloads.push(doc.documentId);
    persist();
    for (const button of document.querySelectorAll(`[data-action="download"][data-index="${index}"]`)) {
      button.disabled=true;
      button.querySelector('small').textContent='✓ In document archive';
    }
    const archive=document.querySelector('#archive-files');
    if (archive) archive.innerHTML=files(visitedEventIds());
    const status=document.querySelector('#download-status');
    if (status) status.textContent=doc.documentTitle+' added to the document archive.';
  }

  function play() {
    if (state.round >= rounds.length) { debrief(); return; }
    const e = event();
    const r = role();
    const last = state.resolved ? state.history.at(-1) : null;
    app.innerHTML = `<div class="game incident-game">
      <aside class="panel command-radio" id="command-radio" aria-label="Command radio">${radioPanel(e)}</aside>
      <div class="stack incident-main">
      <section class="hero"><canvas aria-hidden="true"></canvas><div class="hero-copy">
        <p class="eyebrow">/// INCIDENT ${state.round+1} / ${rounds.length}</p><h1>${esc(e.eventName)}</h1>
      </div></section>
      <section class="panel incident-briefing"><h2>Incident briefing</h2><p>${esc(e.eventDescription)}</p></section>
      <section class="panel incident-board">${last ? `<h2>${esc(last.title)}</h2>${last.notice ? '<p class="eyebrow">'+esc(last.notice)+'</p>' : ''}<p>${esc(last.outcome)}</p>
        ${roundResults(last)}
        ${last.review ? allocationReview(last.review) : ''}
        <figure class="city-condition"><canvas id="city-damage" role="img" aria-label="Illustration of city damage based on current telemetry"></canvas>
        <figcaption>City condition · ${state.scores.integrity}% structural integrity</figcaption></figure>
        <button class="primary skip" data-action="next">${state.round+1===rounds.length?'View debrief':'Next incident'} →</button>` :
        challengeBoard(e)}</section>
      </div><aside class="stack incident-sidebar" aria-label="Incident resources">${telemetry()}
      <section class="panel"><p class="eyebrow">/// PERSONNEL</p><h3>${esc(r.roleTitle)}</h3>
      <p class="sub">${esc(skillName(r))} · ${esc(r.accessDescription)}</p>
      <p class="sub skip">${priorities(r).map(([id,direction]) =>
        esc(scoreMap[id].scoreTitle) + ' ' + direction).join(' · ')}</p>
      <p class="sub skip">Your dossier tracks these objectives. Response previews show the projected change to your priority metrics.</p>
      <button class="secondary skip" data-action="dossier">Role dossier</button>
      </section>
      <section class="panel"><p class="eyebrow">/// DOCUMENT ARCHIVE</p>
      <div id="archive-files">${files(visitedEventIds())}</div>
      <p class="sub" id="download-status" role="status"></p></section>
      <div class="actions"><button class="secondary" data-action="log">Decision log</button><button class="secondary" data-action="home">Main menu</button></div></aside></div>`;
    paintScene(app.querySelector('canvas'),state.round,e.eventId);
    if (last) paintDamage(app.querySelector('#city-damage'),state.scores);
  }

  function priorities(r) {
    return [[r.favours,'↑'],[r.against,'↓']].filter(([id]) => id);
  }

  function signed(value) {
    return value > 0 ? '+' + value : value < 0 ? '−' + Math.abs(value) : '0';
  }

  function roundResults(last) {
    return `<div class="round-results">${scores.map(score => {
      const id = score.scoreId;
      const delta = last.changes[id] ?? 0;
      const after = state.scores[id];
      return `<div class="result-stat"><span>${esc(score.scoreTitle)}</span>
        <strong>${after}% <b data-delta="${Math.sign(delta)}">${signed(delta)} pts</b></strong>
        <div class="meter"><span style="width:${after}%;background:${esc(score.barColor)}"></span></div></div>`;
    }).join('')}</div>`;
  }

  function challengeBoard(e) {
    const challenge = challenges[e.eventId];
    const puzzle = state.puzzle;
    if (!puzzle || (challenge.mode==='wave' && puzzle.target===undefined) ||
        (challenge.mode==='order' && puzzle.version!==challenge.draftVersion) ||
        (challenge.mode==='allocation' && puzzle.assignments?.length!==challenge.patients.length) ||
        (challenge.mode==='circuit' && puzzle.tiles?.length!==challenge.rows*challenge.columns)) {
      state.puzzle = initial(challenge);
    }
    return `<h2>${esc(challenge.title)}</h2><p>${esc(challenge.brief)}</p>
      <div class="actions">
        <button class="secondary" data-action="evidence">Open field note ↗</button>
        <button class="secondary" data-action="handover">Hand over incident</button>
      </div>
      <form id="challenge-form">
        <div id="challenge-controls">${render(challenge,state.puzzle,esc)}</div>
        <button class="primary" type="submit">Submit challenge →</button>
        <p id="challenge-feedback" class="sub skip" role="status"></p>
      </form>`;
  }

  app.addEventListener('click', click => {
    const button = click.target.closest('[data-puzzle]');
    if (!button) return;
    const challenge = challenges[event().eventId];
    const {puzzle,cell} = button.dataset;
    const index = Number(cell);
    change(challenge,state.puzzle,puzzle,index);
    persist();
    const board = document.querySelector('#challenge-controls');
    board.innerHTML = render(challenge,state.puzzle,esc);
    document.querySelector('#challenge-feedback').textContent = '';
    const moved = index + (puzzle==='up'?-1:puzzle==='down'?1:0);
    const target = board.querySelector(`[data-puzzle="${puzzle}"][data-cell="${moved}"]:enabled`) ??
      board.querySelector(`[data-cell="${moved}"]:enabled`);
    target?.focus();
  });

  app.addEventListener('input', input => {
    if (input.target.name!=='allocation-rationale') return;
    state.puzzle.rationale = input.target.value;
    persist();
  });

  app.addEventListener('change', input => {
    const field = input.target;
    if (field.id==='radio-contact') {
      radioRecipient = field.value;
      refreshRadio('contact');
      return;
    }
    if (field.dataset?.allocation!==undefined) {
      state.puzzle.assignments[Number(field.dataset.allocation)] = field.value;
      document.querySelector('#allocation-capacity').innerHTML =
        allocationCapacity(challenges[event().eventId],state.puzzle,esc);
      document.querySelector('#challenge-feedback').textContent = '';
      persist();
      return;
    }
    if (!field.name?.startsWith('wave-')) return;
    const challenge = challenges[event().eventId];
    state.puzzle[field.name.slice(5)] = Number(field.value);
    persist();
    document.querySelector('#wave-plot').innerHTML = wavePlot(challenge,state.puzzle);
    document.querySelector('#wave-description').textContent = challenge.targets[state.puzzle.target].description;
    document.querySelector('#challenge-feedback').textContent = '';
  });

  app.addEventListener('submit', submit => {
    if (submit.target.id !== 'challenge-form') return;
    submit.preventDefault();
    if (state.resolved) return;
    const challenge = challenges[event().eventId];
    const password = submit.target.elements.namedItem('password');
    const rationale = submit.target.elements.namedItem('allocation-rationale');
    const result = evaluate(challenge,state.puzzle,password?.value ?? rationale?.value);
    if (result.message) {
      persist();
      if (password) { password.value=''; password.focus(); }
      document.querySelector('#challenge-feedback').textContent = result.message;
      if (password) document.querySelector('#attempts').textContent =
        (challenge.attempts-state.puzzle.attempts) + ' attempts remaining';
      return;
    }

    const choices = (result.ids ?? [result.id]).map(id => event().decisions.findIndex(d => d.decisionId === id));
    verified = {choices, variant:result.variant ?? 0, review:result.review};
    if (result.forced) {
      commit(choices[0],'Three incorrect passwords. The terminal locked and applied the default response.');
      return;
    }
    show(choices.length > 1 ? 'Response authorized' : 'Challenge result',
      (result.detail ? '<p class="sub">'+esc(result.detail)+'</p>' : '') + choices.map(index => {
      const decision = event().decisions[index];
      const changes = effects(decision,verified.variant);
      const forecast = priorities(role()).map(([id,direction]) =>
        esc(scoreMap[id].scoreTitle) + ' ' + direction + ' · ' + signed(changes[id] ?? 0) + ' pts'
      ).join('<br>');
      return `<section class="response-option"><h3>${esc(decision.decisionTitle)}</h3>
        <p>${esc(decision.decisionDescription)}</p><p class="sub">${forecast}</p>
        <button class="primary skip" data-action="commit" data-index="${index}">Execute response →</button></section>`;
    }).join(''));
  });

  function commit(index,notice) {
    if (state.resolved || !verified?.choices.includes(index)) return;
    const e=event(), d=e.decisions[index], changes=effects(d,verified.variant);
    const outcome = Array.isArray(d.decisionOutcome) ? d.decisionOutcome[verified.variant] : d.decisionOutcome;
    const review=verified.review;
    verified=null;
    for (const [id,value] of Object.entries(changes)) state.scores[id]+=value;
    state.history.push({event:e.eventName,title:d.decisionTitle,outcome,changes,notice,review});
    state.resolved=true;
    
    dialog.close();
    persist();
    play();
    app.querySelector('[data-action="next"]').focus();
  }

  function effects(decision, variant) {
    const effect = decision.decisionEffect;
    const changes = {...(Array.isArray(effect) ? effect[variant] : effect)};
    const limit = scenario.scenarioMaxScoreEffectPerRound;
    return Object.fromEntries(Object.entries(changes).map(([id,value]) => {
      const before = state.scores[id];
      return [id,clamp(before + Math.max(-limit,Math.min(limit,value))) - before];
    }));
  }

  function cityEnding() {
    return scenario.scenarioEndings.find(ending => Object.entries(ending.conditions).every(([id,rule]) => {
      const value = state.scores[id];
      return (rule.min === undefined || value >= rule.min) &&
        (rule.max === undefined || value <= rule.max);
    }));
  }

  function debrief() {
    const r = role();
    const city = cityEnding();
    const ending = conditionsMet(r.end_conditions.ruin) ? 'ruin' : conditionsMet(r.end_conditions.win) ? 'win' : 'lose';
    app.innerHTML = `<div class="game"><div class="stack"><section class="panel">
      <p class="eyebrow">/// MISSION DEBRIEF</p><h1>${esc(city.title)}</h1>
      <p class="outcome">${esc(city.description)}</p>
      <figure class="city-condition"><canvas id="final-city" role="img" aria-label="Illustration of the city after the final incident"></canvas>
        <figcaption>City condition · ${state.scores.integrity}% structural integrity</figcaption></figure>
      <section class="personal-result" data-result="${ending}">
        <p class="eyebrow">/// PERSONAL ROLE RESULT</p>
        <h2>${ending==='win'?'Personal win':ending==='ruin'?'Personal loss · Ruin':'Personal loss'}</h2>
        <h3>${esc(r.roleTitle)}</h3><p>${esc(r.end_descriptions[ending])}</p>
        <ul>${Object.entries(r.end_conditions.win).map(([id,rule])=>{
          const actual=state.scores[id];
          const passed=rule.greaterThan?actual>rule.value:actual<rule.value;
          return `<li>${passed?'✓':'×'} ${esc(scoreMap[id].scoreTitle)} · ${actual}% · needed ${rule.greaterThan?'above':'below'} ${rule.value}%</li>`;
        }).join('')}</ul>
      </section>
      <div class="actions"><button class="primary" data-action="home">Return to role selection →</button>
      <button class="secondary" data-action="archive">Archive</button><button class="secondary" data-action="radio-history">Radio transcripts</button></div></section>
      <section class="panel"><h2>Decision log</h2>${log()}</section></div><aside>${telemetry()}</aside></div>`;
    paintDamage(app.querySelector('#final-city'),state.scores);
  }

  function allocationReview(review) {
    return `<details class="incident-file allocation-review"><summary>Hospital manifest and rationale</summary>
      <div class="file-body">
        <p><strong>Transfers</strong><br>${review.assignments.map(item=>esc(item.patient)+' → '+esc(item.site)).join('<br>')}</p>
        <p><strong>Waiting at the hospital</strong><br>${esc(review.waiting.join(', '))}</p>
        <p><strong>Your dispatch rationale</strong><br><span class="outcome">${esc(review.rationale)}</span></p>
        <p class="sub">Debrief question: Which constraint mattered most, and how would your plan change if it were relaxed?</p>
      </div></details>`;
  }

  function log() {
    return state.history.length ? '<ol class="log">' + state.history.map(item =>
      `<li><strong>${esc(item.event)} · ${esc(item.title)}</strong><br>${item.notice ? esc(item.notice)+'<br>' : ''}${esc(item.outcome)}${item.review ? allocationReview(item.review) : ''}</li>`).join('') +
      '</ol>' : '<p class="sub">No decisions recorded.</p>';
  }

  function fileBody(doc) {
    const body = Array.isArray(doc.body)
      ? `<div class="table-scroll"><table><thead><tr>${doc.headers.map(header => '<th>'+esc(header)+'</th>').join('')}</tr></thead>
        <tbody>${doc.body.map(row => '<tr>'+row.map(cell=>'<td>'+esc(cell)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
      : '<p>' + esc(doc.body) + '</p>';
    return `<p class="sub">${esc(doc.documentDescription)}</p>${body}${doc.footer ? '<p>'+esc(doc.footer)+'</p>' : ''}`;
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
        show(r.roleTitle, `<p>${esc(r.brief)}</p><h3>${esc(r.accessTitle)}</h3><p>${esc(r.accessDescription)}</p><h3>Objectives</h3><p>${priorities(r).map(([id,direction])=>esc(scoreMap[id].scoreTitle)+' '+direction).join(' · ')}</p><h3>Pressures</h3><ul>${r.pressures.map(p=>'<li>'+esc(p)+'</li>').join('')}</ul>`);
        break;
      }
      case 'start':
        radioRecipient='';
        state={role:selected,round:0,resolved:false,history:[],
          scores:Object.fromEntries(scores.map(s=>[s.scoreId,s.scoreValue]))};
        persist(); play(); window.scrollTo(0,0); break;
      case 'resume': radioRecipient=''; state=saved; play(); window.scrollTo(0,0); break;
      case 'home': saved=state; state=null; landing(); window.scrollTo(0,0); break;
      case 'radio-send': sendRadio(button.dataset.prompt); break;
      case 'download': downloadFile(index); break;
      case 'handover': {
        const fallback=challenges[event().eventId].handover;
        show('Hand over incident', '<p>'+esc(roleTitle(fallback.role))+' has a standing response. Handing over will apply that response and close this incident.</p>'+
          '<button class="primary" data-action="handover-confirm">Confirm handover →</button>');
        break;
      }
      case 'handover-confirm': {
        const e=event(), fallback=challenges[e.eventId].handover;
        const decision=e.decisions.findIndex(item=>item.decisionId===fallback.decision);
        verified={choices:[decision],variant:fallback.variant};
        commit(decision,fallback.notice);
        break;
      }
      case 'radio-history': show('Radio transcripts',radioHistory(state.round) || '<p>No conversations recorded.</p>'); break;
      case 'archive':
        show('Document archive',files(visitedEventIds())); break;
      case 'file': {
        const doc = documents[index];
        if (!doc || !availableFiles(visitedEventIds()).includes(doc)) break;
        const back = '<button class="secondary skip" data-action="archive">← Document archive</button>';
        show(doc.documentTitle,fileBody(doc)+back);
        break;
      }
      case 'log': show('Decision log',log()); break;
      case 'evidence': {
        const challenge = challenges[event().eventId];
        show(challenge.source, '<p>' + esc(challenge.evidence) + '</p>' +
          (challenge.note ? '<blockquote>' + challenge.note.map(line=>esc(line)).join('<br>') + '</blockquote>' : ''));
        break;
      }
      case 'commit': commit(index); break;
      case 'next': radioRecipient=''; state.puzzle=null; state.round++; state.resolved=false; persist(); play(); window.scrollTo(0,0); break;
    }
  });

  landing();
}
