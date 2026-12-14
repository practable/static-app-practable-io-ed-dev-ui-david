import {initialAllocation, evaluateAllocation, renderAllocation} from './triage.js';
import {initialWave, evaluateWave, renderWave} from './wave.js';

const directions = [[1,-1,0,4],[2,0,1,8],[4,1,0,1],[8,0,-1,2]];
const rotate = mask => ((mask << 1) & 15) | (mask >> 3);
const shift = (items, index, delta) => {
  const next = [...items];
  [next[index], next[index + delta]] = [next[index + delta], next[index]];
  return next;
};

export function initial(challenge) {
  switch (challenge.mode) {
    case 'password': return {attempts:0};
    case 'wave': return initialWave(challenge);
    case 'order': return {items:[...challenge.items],version:challenge.draftVersion};
    case 'allocation': return initialAllocation(challenge);
    case 'circuit': return {tiles:challenge.tiles.flat()};
    case 'deduction': return {marker:null};
  }
}

export function change(challenge, state, command, index) {
  switch (command) {
    case 'up': case 'down':
      state.items = shift(state.items,index,command === 'up' ? -1 : 1);
      break;
    case 'wire': {
      const options = challenge.switches?.[index];
      state.tiles[index] = options
        ? options[(options.indexOf(state.tiles[index]) + 1) % options.length]
        : rotate(state.tiles[index]);
      break;
    }
    case 'marker': state.marker=index; break;
  }
}

function circuit(challenge,state) {
  const {rows,columns,sourceRow} = challenge;
  const start = sourceRow * columns;
  if (!(state.tiles[start] & 8)) return {seen:new Set(),exits:[],leaks:0};
  const seen = new Set([start]);
  const exits = [];
  let leaks = 0;
  for (const cell of seen) {
    const row=Math.floor(cell/columns), col=cell%columns;
    for (const [bit,dy,dx,opposite] of directions) {
      if (!(state.tiles[cell] & bit)) continue;
      const y=row+dy, x=col+dx;
      const neighbor=y*columns+x;
      if (x===columns && challenge.terminals[row]) exits.push(row);
      else if (x===-1 && row===sourceRow) continue;
      else if (x<0 || x>=columns || y<0 || y>=rows || !(state.tiles[neighbor] & opposite)) leaks++;
      else seen.add(neighbor);
    }
  }
  return {seen,exits,leaks};
}

export function evaluate(challenge,state,answer) {
  const outcomes = challenge.outcomes;
  switch (challenge.mode) {
    case 'password':
      if (String(answer).trim().toUpperCase() === challenge.password) return {ids:challenge.authorized};
      state.attempts++;
      if (state.attempts >= challenge.attempts) return {id:challenge.fallback, forced:true};
      return {message:`Password rejected. ${challenge.attempts-state.attempts} attempts left.`};
    case 'wave': return evaluateWave(challenge,state);
    case 'order': {
      const matched=challenge.rules.filter(([rule,a,b]) => {
        const first=state.items.indexOf(a);
        const second=state.items.indexOf(b);
        if (rule==='first') return first===0;
        if (rule==='last') return first===state.items.length-1;
        if (rule==='adjacent') return first+1===second;
        return first<second;
      }).length;
      return {
        id:outcomes[matched>=challenge.stabilizationMinimum?2:matched>=challenge.demolitionMinimum?1:0],
        detail:`${matched} of ${challenge.rules.length} movement constraints met.`
      };
    }
    case 'allocation': return evaluateAllocation(challenge,state,answer);
    case 'circuit': {
      const {exits,leaks}=circuit(challenge,state);
      if (exits.length!==1) return {message:'Connect the supply to exactly one destination.'};
      const terminal=challenge.terminals[exits[0]];
      if (leaks && !terminal.allowsOpenBranch) {
        return {message:`${terminal.label} is connected, but its interlock detected an open branch. Close it before energizing the feeder.`};
      }
      return {id:terminal.decision,variant:leaks?0:1,
        detail:`${terminal.label} has continuity from IN. ${leaks?'An open branch remains on the live route.':'No open branches detected.'}`};
    }
    case 'deduction': {
      if (state.marker===null) return {message:'Place a marker before transmitting.'};
      const landmarks=Object.entries(challenge.landmarks);
      const row = cell => Math.floor(cell/challenge.columns);
      const col = cell => cell%challenge.columns;
      const bearings=Number(row(state.marker)===row(Number(landmarks[0][0]))) +
        Number(col(state.marker)===col(Number(landmarks[1][0])));
      return bearings===2 ? {ids:challenge.authorized} : {id:outcomes[bearings]};
    }
  }
}

export function render(challenge,state,esc) {
  const button=(action,index,label,attributes='') =>
    `<button type="button" class="secondary puzzle-action" data-puzzle="${action}" data-cell="${index}" ${attributes}>${label}</button>`;
  switch (challenge.mode) {
    case 'password':
      return `<label class="password">Terminal password <input name="password" type="password" autocomplete="off" required></label>
        <p class="sub" id="attempts">${challenge.attempts-state.attempts} attempts remaining</p>`;
    case 'wave': return renderWave(challenge,state,esc);
    case 'order':
      return `<ol class="order-board">${state.items.map((item,i) => `<li><span>${i+1}. ${esc(item)}</span><div>
        ${button('up',i,'↑',`aria-label="Move ${esc(item)} up" ${i===0?'disabled':''}`)}
        ${button('down',i,'↓',`aria-label="Move ${esc(item)} down" ${i===state.items.length-1?'disabled':''}`)}
      </div></li>`).join('')}</ol>`;
    case 'allocation': return renderAllocation(challenge,state,esc);
    case 'circuit': {
      const {seen,exits}=circuit(challenge,state);
      const ports=['north','east','south','west'];
      return `<div class="circuit-board" style="--columns:${challenge.columns}">${Array.from({length:challenge.rows},(_,row) => {
        const cells=state.tiles.slice(row*challenge.columns,(row+1)*challenge.columns);
        return `<span class="terminal">${row===challenge.sourceRow?'IN →':''}</span>
          ${cells.map((mask,col) => {
            if (!mask) return '<span class="circuit-empty" aria-hidden="true"></span>';
            const index=row*challenge.columns+col;
            const label=ports.filter((_,bit)=>mask&(1<<bit)).join(', ');
            const isSwitch=Boolean(challenge.switches[index]);
            return button('wire',index,`<span class="wire-core" aria-hidden="true"></span>
              ${ports.map((port,bit)=>mask&(1<<bit)?`<span class="wire ${port}" aria-hidden="true"></span>`:'').join('')}`,
              `aria-label="Row ${row+1}, column ${col+1}${isSwitch?', switch':''}: ${label}" data-powered="${seen.has(index)}" data-switch="${isSwitch}"`);
          }).join('')}
          <span class="terminal ${exits.includes(row)?'accent':''}">${challenge.terminals[row]?.label ?? ''}</span>`;
      }).join('')}</div>`;
    }
    case 'deduction':
      return `<div class="marker-grid" style="--columns:${challenge.columns}">${Array.from({length:challenge.rows*challenge.columns},(_,i)=>{
        const landmark=challenge.landmarks[i];
        const marked=state.marker===i;
        return button('marker',i,marked?'⊕':landmark?esc(landmark):'·',
          `aria-label="Row ${Math.floor(i/challenge.columns)+1}, column ${i%challenge.columns+1}${landmark?', '+esc(landmark):''}" aria-pressed="${marked}"`);
      }).join('')}</div>`;
  }
}
