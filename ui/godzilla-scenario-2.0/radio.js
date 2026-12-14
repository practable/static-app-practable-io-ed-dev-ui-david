export function contactRoute(comms,eventId,player,recipient) {
  if (player===recipient) return {kind:'notes'};
  if (comms.direct[player]?.includes(recipient)) {
    return {kind:player==='journalist'?'backchannel':'direct'};
  }
  const relay = comms.relays.find(rule =>
    rule.from.includes(player) && rule.to===recipient && (!rule.events || rule.events.includes(eventId))
    && comms.direct[player]?.includes(rule.via) && comms.direct[rule.via]?.includes(recipient)
  );
  return relay ? {kind:'relay',via:relay.via} : null;
}

export function prompts(comms,eventId,player,recipient) {
  const preset = comms.incidents[eventId]?.[recipient];
  const route = contactRoute(comms,eventId,player,recipient);
  if (!preset || !route) return [];
  const own = route.kind === 'notes';
  const briefing = comms.briefings[eventId];
  const source = briefing.role === recipient;
  const voice = comms.voices[recipient];
  const address = !own && voice.audiences[player];
  const inVoice = reply => address ? address + ' ' + reply : reply;
  const perspective = own ? (preset.note ?? preset.reply) : preset.reply;
  return [
    {id:'briefing',question:comms.messages.briefing,
      reply:inVoice(source?perspective:
        (comms.referrals[eventId]?.[recipient] ?? voice.noBriefing)),
      files:source?briefing.files:[]},
    {id:'perspective',question:comms.messages.perspective,
      reply:inVoice(perspective),files:[]},
    {id:'accountability',question:comms.messages.accountability,
      reply:inVoice(voice.accountability),files:[]}
  ];
}

export function recordExchange(comms,eventId,player,recipient,promptId,transcript,limit) {
  if (transcript.filter(item=>item.promptId).length >= limit ||
      transcript.some(item=>item.recipient===recipient && item.promptId===promptId)) return null;
  const prompt = prompts(comms,eventId,player,recipient).find(item=>item.id===promptId);
  if (!prompt) return null;
  return {recipient,route:contactRoute(comms,eventId,player,recipient),promptId,...prompt};
}
