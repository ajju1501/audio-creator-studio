import type { Language, Role, Voice } from './types';

// Telugu voices chosen by ear on Dec 26, 2026.
export const APPROVED_TELUGU = {
  girl: { speaker: 'sravani_te_companion', pace: 1.05, pitch: 0.2 },
  boy: { speaker: 'charan_te_companion', pace: 1.1, pitch: 0.35 },
  grandmother: { speaker: 'roopa_hi_narration', pace: 0.8, pitch: -0.3, aged: true },
} satisfies Record<string, Voice>;

// How each role is performed, whichever speaker is used.
const STYLE: Record<Role, Omit<Voice, 'speaker'>> = {
  girl: { pace: 1.05, pitch: 0.2 },
  boy: { pace: 1.1, pitch: 0.35 },
  woman: { pace: 1, pitch: 0 },
  man: { pace: 1, pitch: 0 },
  grandmother: { pace: 0.8, pitch: -0.3, aged: true },
  grandfather: { pace: 0.8, pitch: -0.25, aged: true },
  narrator: { pace: 0.95, pitch: 0 },
};

const FEMALE_ROLES: ReadonlySet<Role> = new Set(['girl', 'woman', 'grandmother']);
export const isFemaleRole = (role: Role) => FEMALE_ROLES.has(role);

interface Cast {
  lead: Record<Role, string>; // First choice for each role. Never the same person twice within a language.
  female: string[]; // Further choices, best first.
  male: string[];
}

const CAST: Record<Language, Cast> = {
  'te-IN': {
    lead: {
      girl: 'sravani_te_companion', boy: 'charan_te_companion', grandmother: 'roopa_hi_narration',
      woman: 'kavitha_te_narration', man: 'tarun_te_narration', grandfather: 'chiranjeevi_te_stories',
      narrator: 'venkat_te_narration',
    },
    female: ['pooja_te_conversation', 'lavanya_te_narration', 'harika_te_stories_dramatic', 'mounika_te_narration', 'bindu_te_customer'],
    male: ['raviteja_te_narration', 'srinath_te_customer'],
  },
  'hi-IN': {
    lead: {
      girl: 'chhavi_hi_kids', boy: 'kunal_hi_kids', grandmother: 'roopa_hi_narration',
      woman: 'shilpa_hi_narration', man: 'kabir_hi_conversational', grandfather: 'mahesh_hi_documentary',
      narrator: 'shubh_hi_stories_mixed',
    },
    female: ['tanya_hi_narration', 'simran_hi_narration', 'ritu_hi_conversation', 'kavya_hi_conversational'],
    male: ['advait_hi_character', 'ashok_hi_character', 'ratan_hi_documentary', 'manan_hi_conversational'],
  },
  'ta-IN': {
    lead: {
      girl: 'nila_ta_customer', boy: 'arun_ta_customer', grandmother: 'roopa_hi_narration',
      woman: 'meenakshi_ta_narration', man: 'gokul_ta_narration', grandfather: 'senthil_ta_documentary',
      narrator: 'vijay_ta_narration',
    },
    female: ['thenmozhi_ta_customer'],
    male: ['aravind_ta_suspense', 'ilango_ta_customer'],
  },
  'en-IN': {
    lead: {
      girl: 'nupur_en_kids', boy: 'ojas_en_social', grandmother: 'chandrika_en_stories',
      woman: 'aditi_en_stories', man: 'dev_en_conversational', grandfather: 'girish_en_documentary',
      narrator: 'shubh_en_audiobook',
    },
    female: ['ishita_en_stories', 'simran_en_narration', 'roopa_en_conversational', 'neha_en_latenight'],
    male: ['sarang_en_narration', 'rohan_en_recovery', 'varun_en_suspense', 'sunny_en_social'],
  },
  'kn-IN': {
    lead: {
      girl: 'spoorthi_kn_customer', boy: 'yashas_kn_sales', grandmother: 'suchitra_kn_narration',
      woman: 'chaitra_kn_narration', man: 'chetan_kn_conversation', grandfather: 'manjunath_kn_ivr',
      narrator: 'prajwal_kn_narration',
    },
    female: ['hamsa_kn_narration', 'sahana_kn_customer'],
    male: ['darshan_kn_customer'],
  },
  'ml-IN': {
    lead: {
      girl: 'nimisha_ml_companion', boy: 'midhun_ml_companion', grandmother: 'roopa_hi_narration',
      woman: 'anagha_ml_companion', man: 'sreejith_ml_customer', grandfather: 'mahesh_hi_documentary',
      narrator: 'shubh_hi_stories_mixed',
    },
    female: [],
    male: [],
  },
  'mr-IN': {
    lead: {
      girl: 'ishita_mr_conversational', boy: 'kunal_hi_kids', grandmother: 'rupali_mr_stories',
      woman: 'mrunal_mr_narration', man: 'nilesh_mr_conversation', grandfather: 'mukul_mr_stories',
      narrator: 'soham_mr_narration',
    },
    female: ['neha_mr_narration', 'ritu_mr_narration'],
    male: [],
  },
  'bn-IN': {
    lead: {
      girl: 'chhavi_hi_kids', boy: 'kunal_hi_kids', grandmother: 'shilpa_hi_narration',
      woman: 'roopa_bn_conversational', man: 'arnab_bn_conversation', grandfather: 'mahesh_hi_documentary',
      narrator: 'bimal_bn_suspense',
    },
    female: [],
    male: [],
  },
  'gu-IN': {
    lead: {
      girl: 'chhavi_hi_kids', boy: 'kunal_hi_kids', grandmother: 'roopa_hi_narration',
      woman: 'pooja_gu_conversational', man: 'bhavik_gu_conversation', grandfather: 'mahesh_hi_documentary',
      narrator: 'shubh_hi_stories_mixed',
    },
    female: [],
    male: [],
  },
  'pa-IN': {
    lead: {
      girl: 'chhavi_hi_kids', boy: 'kunal_hi_kids', grandmother: 'roopa_hi_narration',
      woman: 'harpreet_pa_narration', man: 'anand_pa_conversation', grandfather: 'jaspal_pa_banking',
      narrator: 'shubh_hi_stories_mixed',
    },
    female: [],
    male: [],
  },
  'od-IN': {
    lead: {
      girl: 'rashmita_or_companion', boy: 'niranjan_or_companion', grandmother: 'roopa_hi_narration',
      woman: 'barsha_or_stories', man: 'manas_or_customer', grandfather: 'prasanta_or_documentary',
      narrator: 'debasish_or_narration',
    },
    female: ['jyotirmayee_or_edtech', 'snigdha_or_customer', 'ipsita_or_customer', 'subhashree_or_customer'],
    male: ['ashis_or_customer'],
  },
};

export const person = (speaker: string) => speaker.split('_')[0];

/**
 * Picks one voice per character, in order. The same roles and language always give the same cast.
 * The first character of each role gets that role's lead voice; the rest get the next unused person.
 */
export function castVoices(roles: readonly Role[], language: Language): Voice[] {
  const cast = CAST[language];
  const hindi = CAST['hi-IN'];
  const voices: (Voice | undefined)[] = roles.map(() => undefined);
  const used = new Set<string>();

  const seen = new Set<Role>();
  roles.forEach((role, i) => {
    if (seen.has(role)) return;
    seen.add(role);
    const speaker = cast.lead[role];
    used.add(person(speaker));
    voices[i] = { speaker, ...STYLE[role] };
  });

  let repeats = 0;
  return roles.map((role, i) => {
    const chosen = voices[i];
    if (chosen) return chosen;
    const own = isFemaleRole(role)
      ? [...cast.female, cast.lead.woman, cast.lead.girl, cast.lead.grandmother]
      : [...cast.male, cast.lead.man, cast.lead.narrator, cast.lead.grandfather, cast.lead.boy];
    // Languages with few voices of their own borrow Hindi voices.
    const choices = [...own, ...(isFemaleRole(role) ? hindi.female : hindi.male)];
    const speaker = choices.find((id) => !used.has(person(id)));
    if (speaker) {
      used.add(person(speaker));
      return { speaker, ...STYLE[role] };
    }
    // Everyone is taken: reuse a voice at a different pitch so the two still sound apart.
    repeats += 1;
    const pitch = STYLE[role].pitch > 0 ? STYLE[role].pitch - 0.12 * repeats : STYLE[role].pitch + 0.12 * repeats;
    return { speaker: choices[repeats % choices.length], ...STYLE[role], pitch: Math.max(-0.5, Math.min(0.5, Number(pitch.toFixed(2)))) };
  });
}
