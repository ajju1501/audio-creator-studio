// Bulbul v4 Flash speakers suited to stories, from the list in Sarvam's API reference (December 2026).
import type { Language } from '../types';

const SPEAKERS: Record<Language, string> = {
  'te-IN': 'charan_te_companion chiranjeevi_te_stories harika_te_stories_dramatic kavitha_te_conversation kavitha_te_narration lavanya_te_narration mounika_te_narration pooja_te_conversation raviteja_te_narration sravani_te_companion tarun_te_narration venkat_te_narration',
  'hi-IN': 'aayan_hi_conversational aditya_hi_conversational advait_hi_character amit_hi_conversational anand_hi_documentary ashok_hi_character ashutosh_hi_conversational chhavi_hi_kids girish_hi_devotional ishita_hi_devotional kabir_hi_conversational kavya_hi_conversational kunal_hi_kids mahesh_hi_documentary manan_hi_conversational mani_hi_conversational mani_hi_devotional mohit_hi_conversational mukul_hi_suspense nachiket_hi_devotional rahul_hi_conversational ratan_hi_devotional ratan_hi_documentary ratan_hi_latenight ratan_hi_latenight_warm ritu_hi_conversation ritu_hi_kids roopa_hi_companion roopa_hi_conversational roopa_hi_narration sarika_hi_conversation shalini_hi_companion shilpa_hi_narration shreya_hi_conversational shubh_hi_devotional shubh_hi_stories_dramatic shubh_hi_stories_mixed simran_hi_conversation simran_hi_latenight simran_hi_narration suman_hi_companion sumit_hi_conversational tanya_hi_narration tarun_hi_conversational',
  'ta-IN': 'aravind_ta_ads aravind_ta_suspense arun_ta_customer gokul_ta_narration ilango_ta_customer meenakshi_ta_narration senthil_ta_documentary vijay_ta_narration',
  'en-IN': 'aditi_en_stories amelia_en_conversational aparna_en_companion chandrika_en_stories dev_en_conversational deven_en_conversation girish_en_devotional girish_en_documentary ishita_en_stories neha_en_latenight nupur_en_kids ritu_en_latenight roopa_en_conversational rustom_en_suspense sanchita_en_companion sarang_en_narration shalini_en_companion shubh_en_audiobook shubh_en_narration shubh_en_narration_gentle simran_en_conversation simran_en_narration simran_en_therapist sophia_en_conversational varun_en_suspense zarina_en_conversation',
  'kn-IN': 'chaitra_kn_conversation chaitra_kn_narration chetan_kn_conversation darshan_kn_customer hamsa_kn_narration manjunath_kn_ivr prajwal_kn_narration suchitra_kn_narration',
  'ml-IN': 'anagha_ml_companion midhun_ml_companion nimisha_ml_companion sreejith_ml_customer',
  'mr-IN': 'ishita_mr_conversational mrunal_mr_narration mukul_mr_stories neha_mr_narration nilesh_mr_conversation ritu_mr_narration rupali_mr_stories soham_mr_narration',
  'bn-IN': 'arnab_bn_conversation bimal_bn_suspense roopa_bn_conversational',
  'gu-IN': 'bhavik_gu_conversation pooja_gu_conversational pooja_gu_customer',
  'pa-IN': 'anand_pa_conversation anand_pa_customer harpreet_pa_narration jaspal_pa_banking',
  'od-IN': 'ashis_or_customer barsha_or_stories debasish_or_narration ipsita_or_customer niranjan_or_companion prasanta_or_documentary rashmita_or_companion soumya_or_stories',
};

/** 'harika_te_stories_dramatic' -> 'Harika, stories dramatic' */
export function speakerLabel(speaker: string): string {
  const [name = speaker, , ...style] = speaker.split('_');
  return name.charAt(0).toUpperCase() + name.slice(1) + (style.length ? `, ${style.join(' ')}` : '');
}

export const speakersFor = (language: Language): string[] => SPEAKERS[language].split(' ');
