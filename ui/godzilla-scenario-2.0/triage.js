export function initialAllocation(challenge) {
  return {assignments:challenge.patients.map(()=>'')};
}

function assigned(challenge,state) {
  return challenge.patients.flatMap((patient,i) =>
    state.assignments[i] ? [{patient,destination:state.assignments[i]}] : []);
}

function usedSpace(records) {
  return records.reduce((total,{patient})=>total+patient.space,0);
}

export function evaluateAllocation(challenge,state,answer) {
  const moved=assigned(challenge,state);
  if (!moved.length) return {message:'Assign at least one patient to a receiving site.'};
  if (moved.some(entry=>!challenge.sites.some(site=>site.id===entry.destination))) {
    return {message:'Choose a listed receiving site for each transfer.'};
  }
  if (usedSpace(moved)>challenge.capacity) {
    return {message:'The manifest exceeds the vehicle’s transport capacity. Revise the assignments.'};
  }
  for (const site of challenge.sites) {
    const arrivals=moved.filter(entry=>entry.destination===site.id);
    if (arrivals.length>site.beds) return {message:site.name+' cannot receive that many patients.'};
    const incompatible=arrivals.find(({patient})=>!site.accepts.includes(patient.need));
    if (incompatible) return {message:site.name+' cannot provide '+incompatible.patient.need+
      ' for '+incompatible.patient.id+'. Check the receiving worksheet.'};
  }
  const rationale=String(answer ?? '').trim();
  if (!rationale) return {message:'Explain what you prioritized and who would have to wait.'};
  const monitored=moved.filter(({patient})=>patient.group==='monitored').length;
  const ambulatory=moved.length-monitored;
  const mixed=monitored>0 && ambulatory>0;
  const covered=monitored>=challenge.minimumPerGroup && ambulatory>=challenge.minimumPerGroup;
  return {
    id:challenge.outcomes[mixed?2:monitored?0:1],
    variant:covered?0:1,
    detail:`${monitored} monitored and ${ambulatory} ambulatory patients assigned. ${usedSpace(moved)} of ${challenge.capacity} transport spaces used.`,
    review:{
      assignments:moved.map(({patient,destination})=>({
        patient:patient.id,
        site:challenge.sites.find(site=>site.id===destination).name
      })),
      waiting:challenge.patients.filter((_,i)=>!state.assignments[i]).map(patient=>patient.id),
      rationale
    }
  };
}

export function allocationCapacity(challenge,state,esc) {
  const records=assigned(challenge,state);
  const used=usedSpace(records);
  return `<p class="puzzle-status" data-over="${used>challenge.capacity}">TRANSPORT SPACE ${used} / ${challenge.capacity}</p>
    <div class="receiving-capacity">${challenge.sites.map(site=>{
      const reserved=records.filter(record=>record.destination===site.id).length;
      return `<span data-over="${reserved>site.beds}">${esc(site.name)} · ${reserved}/${site.beds} places</span>`;
    }).join('')}</div>`;
}

export function renderAllocation(challenge,state,esc) {
  return `<div id="allocation-capacity" aria-live="polite">${allocationCapacity(challenge,state,esc)}</div>
    <div class="allocation-rows">${challenge.patients.map((patient,i)=>`
      <label class="allocation-row" for="receiving-${i}">
        <span><strong>${esc(patient.id)} · ${esc(patient.group)}</strong>
          <small>Needs ${esc(patient.need)} · ${patient.space} transport ${patient.space===1?'space':'spaces'}</small></span>
        <select id="receiving-${i}" data-allocation="${i}">
          <option value="">Waiting at hospital</option>
          ${challenge.sites.map(site=>`<option value="${esc(site.id)}" ${state.assignments[i]===site.id?'selected':''}>${esc(site.name)}</option>`).join('')}
        </select>
      </label>`).join('')}</div>
    <label class="allocation-rationale">Dispatch rationale
      <span>What did you prioritize, and who bears the cost of waiting?</span>
      <textarea name="allocation-rationale" rows="3" maxlength="800" required>${esc(state.rationale)}</textarea>
    </label>`;
}
