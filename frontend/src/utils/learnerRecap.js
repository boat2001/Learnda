// The recap is a learner's own reflection, rather than another instruction.
// Keep factual statements factual; only actions become "I will...".
const ACTION = /^(add|answer|apply|arrange|ask|avoid|be|begin|blend|break|brush|build|calculate|care|change|check|choose|clap|classify|clean|collect|combine|compare|complete|connect|consider|construct|continue|convert|copy|count|create|describe|design|develop|divide|do|draw|drink|eat|end|estimate|explain|express|find|follow|form|give|group|help|hold|identify|include|introduce|judge|keep|label|learn|leave|let|line|link|listen|locate|look|make|mark|match|measure|mix|model|multiply|name|notice|observe|order|organise|pause|plan|plant|play|point|practise|predict|present|protect|put|read|recognise|record|reduce|remember|remove|repeat|report|respect|retell|revise|rinse|say|seek|select|separate|share|show|sing|sit|sketch|solve|sort|speak|spell|start|state|stay|stop|store|subtract|support|take|talk|tell|test|think|trace|treat|try|turn|understand|use|vary|wait|walk|wash|watch|wear|work|write)\b/i;
const COMMON_FACT_START = /^(a|an|the|this|that|these|those|each|every|some|all|many|one|two|three|in|to|good|simple|traditional|food|festivals|short|songs|children|key|water|air|adding|subtracting|multiplication|division|plants|animals|light|heat|energy|families|people|words|letters|sentences|numbers)\b/i;

function myWords(text) {
  return text
    .replace(/\byourselves\b/gi, 'myself').replace(/\byourself\b/gi, 'myself')
    .replace(/\byours\b/gi, 'mine').replace(/\byour\b/gi, 'my')
    .replace(/\byou are\b/gi, 'I am').replace(/\byou were\b/gi, 'I was')
    .replace(/\byou (can|will|should|must|have|need|want|know|do|use|feel|hear|see|learn|read|write|find|get|make|think)\b/gi, 'I $1')
    .replace(/\b(when|if|as|because|before|after|while|unless|until) you\b/gi, '$1 I')
    .replace(/\byou\b/gi, 'me');
}

export function learnerRecap(value) {
  const raw = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (/^I know that God\b/.test(raw)) return raw.replace(/^I know that/, 'I can describe the belief that');
  if (!raw || /^(I\b|I['’](?:m|ll|ve|d)\b|My\b)/i.test(raw)) return raw;
  if (/^We\b/.test(raw)) return raw.replace(/^We are\b/, 'I am').replace(/^We\b/, 'I').replace(/\bour\b/g, 'my').replace(/\bourselves\b/g, 'myself');
  let text = raw.replace(/^Remember\s*:\s*/i, '');
  // An abbreviated contrast in older imports needs a complete second clause.
  text = text.replace(/;\s*informal(?=\s+(?:with|among)\b)/i, '; use informal register');
  const parts = text.split(/\s*;\s*|(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);
  return parts.map((part) => {
    if (/^I\b/i.test(part)) return part;
    const personal = myWords(part);
    if (/^You\s+/i.test(part)) return personal.replace(/^me\s+/i, 'I ');
    if (/^Always\s+/i.test(part) && ACTION.test(part.replace(/^Always\s+/i, ''))) return `I will always ${myWords(part.replace(/^Always\s+/i, '')).replace(/^\w/, (letter) => letter.toLowerCase())}`;
    if (/^(?:Do not|Don't)\s+/i.test(part)) return `I will not ${myWords(part.replace(/^(?:Do not|Don't)\s+/i, ''))}`;
    if (/^Never\s+/i.test(part)) return `I will never ${myWords(part.replace(/^Never\s+/i, ''))}`;
    const body = personal.charAt(0).toLowerCase() + personal.slice(1);
    const factualSubject = /^\w+\s+(?:is|are|was|were|has|have|can|will|means|shows|helps|uses|needs|does|makes|gives|keeps|happens|changes|includes)\b/i.test(part)
      || /^(?:plant (?:parts|roots|stems|leaves|growth)|(?:work|play) songs)\b/i.test(part);
    if (ACTION.test(part) && !factualSubject) return `I will ${body}`;
    if (factualSubject && ACTION.test(part)) return `I know that ${body}`;
    // Keep proper names, quoted language examples and formulae intact. The
    // fallback is deliberately not a translation or a claim about grammar.
    if (COMMON_FACT_START.test(part)) return `I know that ${body}`;
    if (/^God\b/.test(part)) return `I can describe the belief that ${personal}`;
    if (/^(Ghana(?:['’]s)?|Jesus|Allah|Christians?|Muslims?|English|Twi|French|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/.test(part)) return `I know that ${personal}`;
    return `I will remember: ${personal}`;
  }).map((part) => /[.!?]$/.test(part) ? part : `${part}.`).join(' ');
}
