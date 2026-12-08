import type { Memory } from "../domain.ts";

export type Fact = { key:string; text:string; confidence:number; tags:string[] };
const synonyms:Record<string,string> = {
  prefer:"preference",favorite:"preference",favourite:"preference",like:"preference",likes:"preference",
  beverage:"drink",drinks:"drink",coffee:"drink",tea:"drink",espresso:"drink",
  gym:"exercise",workout:"exercise",training:"exercise",appointment:"meeting",meet:"meeting",
  cash:"money",funds:"money",finance:"money",meal:"food",lunch:"food",dinner:"food",
};
const stop = new Set(["about","what","that","have","from","your","with","remember","recall","memory","memories","search","tell","when","this","which","does","the","and","for","you","are","was","did","can","please","has"]);
function words(value:string) {
  return (value.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])
    .filter(word => !stop.has(word)).map(word => word.length>5 ? word.replace(/(?:ing|ed|s)$/,"") : word);
}

export function extractFacts(input:string):Fact[] {
  if (/^\s*(?:remember\b|\/remember\b)/i.test(input)) return [];
  const facts = new Map<string,Fact>();
  for (const raw of input.split(/(?:\r?\n|\.\s+|;\s+)/).slice(0,6)) {
    const sentence = raw.trim().replace(/\.$/,"");
    if (!sentence || sentence.length>320 || /[?"]/.test(sentence)) continue;
    const favorite = /^my favou?rite ([\p{L} ]{2,34}) (?:is|used to be .* but is now) (.+)$/iu.exec(sentence);
    const direct = /^my (name|pronouns|timezone|home city|work city|job title|diet|work hours) (?:is|are) (.+)$/i.exec(sentence);
    const prefer = /^i (?:now )?prefer (.+?)(?: for ([\p{L} ]{2,34}))?$/iu.exec(sentence);
    const future = /^i (?:need to|will|promised to) (.+?)(?: by | on )(.+)$/i.exec(sentence);
    const detail = favorite ?? direct;
    const topics = (value:string) => words(value).slice(0,4).map(word => synonyms[word] ?? word);
    let fact:Fact|undefined;
    if (detail) {
      const subject = detail[1].toLowerCase().trim();
      const label = favorite ? "preference" : "profile";
      fact = {key:`${label}:${subject}`,text:sentence,confidence:.97,tags:[label,...topics(subject)]};
    } else if (prefer) {
      const subject = prefer[2]?.toLowerCase().trim() || topics(prefer[1])[0] || "general";
      fact = {key:`preference:${subject}`,text:sentence,confidence:.89,tags:["preference",...topics(subject)]};
    } else if (future) {
      const subject = topics(future[1]).join("-");
      if (subject) fact = {key:`commitment:${subject}`,text:sentence,confidence:.83,tags:["commitment",...topics(future[1])]};
    }
    if (fact) facts.set(fact.key,fact);
  }
  return [...facts.values()];
}

export function recall(memories:Memory[],query:string,limit=5) {
  const terms = [...new Set(words(query))];
  return memories.map(memory => {
    const candidates = new Set(words([memory.text,...(memory.tags ?? [])].join(" ")));
    const score = terms.reduce((sum,word) => sum + (candidates.has(word) ? 4 :
      [...candidates].some(option => (synonyms[option] ?? option)===(synonyms[word] ?? word)) ? 1 : 0),0);
    return {memory,score};
  }).filter(({score}) => !terms.length || score>0)
    .sort((a,b) => b.score-a.score || b.memory.id-a.memory.id).slice(0,limit).map(({memory}) => memory);
}
