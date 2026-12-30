const ACRONYMS = new Set(['ASAP', 'EOD', 'FYI', 'ETA', 'TBH', 'IMO', 'RSVP']);

const HARSH_WORDS = ['annoying', 'stupid', 'useless', 'idiotic', 'idiot', 'ridiculous', 'pathetic'];
const PASSIVE_MARKERS = ['whatever', 'as i said', 'per my last', 'fine then', 'obviously', 'i guess', 'forget it'];
const POLITE_MARKERS = ['please', 'thank you', 'thanks', 'could you', 'would you', 'appreciate', 'kindly'];
const URGENT_MARKERS = ['urgent', 'asap', 'deadline', 'immediately', 'right away', 'overdue', 'due yesterday'];

function countMatches(text, phrases) {
  return phrases.reduce((n, p) => (text.includes(p) ? n + 1 : n), 0);
}

function detectTone(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const shouty = words.filter((w) => w.length > 3 && w === w.toUpperCase() && /[A-Z]/.test(w)).length;
  const exclamations = (text.match(/!/g) || []).length;
  const harsh = countMatches(text, HARSH_WORDS);
  const passive = countMatches(text, PASSIVE_MARKERS);
  const polite = countMatches(text, POLITE_MARKERS);
  const urgent = countMatches(text, URGENT_MARKERS);

  if (harsh > 0 || (shouty >= 2 && exclamations >= 1)) return 'aggressive';
  if (passive >= 2 || (passive >= 1 && exclamations >= 2)) return 'passive';
  if (urgent >= 1 && polite === 0) return 'urgent';
  if (polite >= 2) return 'polite';
  return 'neutral';
}

const TONE_LABELS = {
  aggressive: 'Frustrated and forceful',
  passive: 'Passive-aggressive and dismissive',
  urgent: 'Pressing and impatient',
  polite: 'Warm and courteous',
  neutral: 'Neutral and informative',
};

const IMPACTS = {
  aggressive:
    'The recipient may feel attacked and go on the defensive, focusing on the tone rather than the actual request. They might deprioritise the request or respond defensively.',
  passive:
    'Sarcasm and dismissive phrasing create distance. The recipient likely senses the frustration but may feel unsure what you actually want them to do, slowing things down.',
  urgent:
    'The urgency is clear, but without a courteous frame it can read as demanding. The recipient may comply, yet the interaction feels transactional rather than collaborative.',
  polite:
    'The message is friendly and easy to receive. The request still comes through clearly, and the recipient is likely to respond positively and promptly.',
  neutral:
    'The message communicates its point without strong emotional charge. It is clear, though a touch of warmth could make it feel more engaging to the recipient.',
};

function detectIntent(text, tone) {
  const isQuestion = /\?/.test(text);
  const isRequest = /\b(can you|could you|would you|please|send|share|need|follow up|update)\b/i.test(text);
  const isComplaint = tone === 'aggressive' || tone === 'passive';

  if (isComplaint && isRequest)
    return 'Voicing frustration while pushing for a deliverable or update — the underlying ask is action, but it is wrapped in complaint.';
  if (isComplaint)
    return 'Expressing dissatisfaction. There is an implied demand for change, but the actual request is never stated directly.';
  if (isRequest && isQuestion)
    return 'Making a request framed as a question, seeking both an action and confirmation that it can be done.';
  if (isRequest) return 'Requesting an action or deliverable and nudging the recipient to respond.';
  if (isQuestion) return 'Asking for information and awaiting a response from the recipient.';
  return 'Sharing information or an observation, with an implicit expectation that the recipient takes note.';
}

const SOFTENERS = [
  [/\bannoying\b/gi, 'frustrating'],
  [/\bstupid\b/gi, 'unclear'],
  [/\buseless\b/gi, 'not helpful'],
  [/\bidiot(ic)?\b/gi, 'unreasonable'],
  [/\bridiculous\b/gi, 'difficult'],
  [/\bpathetic\b/gi, 'disappointing'],
  [/\basap\b/gi, 'as soon as possible'],
  [/\bneeded that report like yesterday\b/gi, 'was hoping to receive that report yesterday'],
  [/\bneeded it like yesterday\b/gi, 'was hoping to receive it yesterday'],
  [/\bneeded ([^,.!?]+) like yesterday\b/gi, 'was hoping to receive $1 yesterday'],
  [/\bthis is getting\b/gi, "I'm finding this"],
  [/\byou never\b/gi, "I haven't yet seen"],
  [/\byou always\b/gi, 'I often see'],
  [/\bwhatever\b/gi, ''],
  [/\bhurry up\b/gi, 'move at a steady pace'],
  [/\bcan'?t you\b/gi, 'could you'],
  [/\bi need ([^,.!?]+) (now|right now)\b/gi, 'I need $1 soon'],
  [/\bwoke up on the wrong side\b/gi, ''],
];

function buildRewrite(raw, tone) {
  let text = raw.trim().replace(/\s+/g, ' ');

  text = text.replace(/\b(lol|lmao|omg|honestly|like,)\b/gi, '');
  text = text.replace(/\b(um+|uh+|er+)\b(?=\s|$)/gi, '');
  text = text.replace(/\b[A-Z]{4,}\b/g, (w) => (ACRONYMS.has(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()));
  text = text.replace(/!{2,}/g, '!').replace(/\?{2,}/g, '?');

  for (const [pattern, replacement] of SOFTENERS) {
    text = text.replace(pattern, replacement);
  }

  text = text
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/,\s*,/g, ',')
    .trim();

  if (text.length > 0) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }
  if (text.length > 0 && !/[.!?]$/.test(text)) {
    text += /[.!?]$/.test(raw.trim()) ? raw.trim().slice(-1) : '.';
  }

  const hasGreeting = /^(hi|hey|hello|dear|good (morning|afternoon|evening))\b/i.test(text);
  const hasThanks = /\b(thanks|thank you|appreciate|cheers)\b/i.test(text);

  let result = '';
  if (!hasGreeting) result += 'Hi there, ';
  result += text;

  if (!hasThanks) {
    if (tone === 'aggressive' || tone === 'passive') result += ' I appreciate your help with this — thanks for understanding.';
    else if (tone === 'urgent') result += ' A quick update would be much appreciated — thanks!';
    else result += ' Thanks so much!';
  }

  return result.replace(/\s{2,}/g, ' ').trim();
}

export function analyzeMessage(message) {
  const tone = detectTone(message.toLowerCase());
  return {
    tone: TONE_LABELS[tone],
    intent: detectIntent(message, tone),
    impact: IMPACTS[tone],
    rewrite: buildRewrite(message, tone),
  };
}
