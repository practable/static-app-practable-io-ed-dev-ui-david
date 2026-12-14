const keys = ['period','amplitude','phase'];

export function initialWave(challenge) {
  return {target:0, ...Object.fromEntries(keys.map(key => [key,challenge.controls[key][0]]))};
}

function valueAt(wave,tick) {
  return wave.amplitude * Math.sin(2 * Math.PI * tick / wave.period + wave.phase * Math.PI / 180);
}

export function evaluateWave(challenge,state) {
  const target = challenge.targets[state.target];
  const error = Array.from({length:96},(_,i) => {
    const tick = i / 8;
    return Math.abs(valueAt(target,tick) + valueAt(state,tick));
  });
  return Math.max(...error) < 0.001
    ? {id:target.decision}
    : {message:'Residual vibration remains. Compare the spacing, height, and alignment of the traces before transmitting.'};
}

export function wavePlot(challenge,state) {
  const target = challenge.targets[state.target];
  const left = 27, right = 486, center = 78, scale = 11, duration = 12;
  const x = tick => left + tick / duration * (right-left);
  const path = fn => Array.from({length:97},(_,i) => {
    const tick = i/8;
    return (i===0?'M':'L')+x(tick).toFixed(2)+','+(center-scale*fn(tick)).toFixed(2);
  }).join(' ');
  return `<svg viewBox="0 0 500 166" role="img" aria-label="Oscilloscope showing incoming signal, counter-wave, and residual. Horizontal ticks show time and vertical ticks show amplitude.">
    ${Array.from({length:13},(_,tick)=>`<line x1="${x(tick)}" y1="12" x2="${x(tick)}" y2="144" class="scope-grid"/>
    <text x="${x(tick)}" y="159" text-anchor="middle">${tick}</text>`).join('')}
    ${[-3,-2,-1,0,1,2,3].map(tick=>`<line x1="${left}" y1="${center-tick*scale}" x2="${right}" y2="${center-tick*scale}" class="scope-grid ${tick===0?'scope-zero':''}"/>
    <text x="21" y="${center-tick*scale+3}" text-anchor="end">${tick}</text>`).join('')}
    <path d="${path(tick=>valueAt(target,tick))}" class="wave-incoming"/>
    <path d="${path(tick=>valueAt(state,tick))}" class="wave-counter"/>
    <path d="${path(tick=>valueAt(target,tick)+valueAt(state,tick))}" class="wave-residual"/>
  </svg>`;
}

export function renderWave(challenge,state,esc) {
  const steps = {period:'Period · ticks',amplitude:'Amplitude · units',phase:'Phase · degrees'};
  return `<label class="wave-target">Signal to cancel
    <select name="wave-target">${challenge.targets.map((target,i)=>`<option value="${i}" ${i===state.target?'selected':''}>${esc(target.name)}</option>`).join('')}</select>
  </label>
  <p class="sub wave-description" id="wave-description">${esc(challenge.targets[state.target].description)}</p>
  <figure class="wave-scope"><div id="wave-plot">${wavePlot(challenge,state)}</div>
    <figcaption><span class="wave-incoming">━ Incoming</span><span class="wave-counter">┄ Counter-wave</span><span class="wave-residual">━ Residual</span></figcaption>
  </figure>
  <div class="wave-controls">${keys.map(key=>`<label>${steps[key]}
    <select name="wave-${key}">${challenge.controls[key].map(value=>`<option ${value===state[key]?'selected':''}>${value}</option>`).join('')}</select>
  </label>`).join('')}</div>`;
}
