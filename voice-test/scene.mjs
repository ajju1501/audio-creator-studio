// One short original scene. Each character is tried with three voices.
export const language = 'te-IN';

export const characters = [
  {
    id: 'vasanthi',
    name: 'Vasanthi',
    role: 'girl',
    text: 'అమ్మమ్మా! రాత్రిపూట జుట్టు విరబోసుకుంటే ఏమవుతుంది?',
    takes: [
      { speaker: 'sravani_te_companion', pace: 1.05, pitch: 0.2 },
      { speaker: 'pooja_te_conversation', pace: 1.05, pitch: 0.2 },
      { speaker: 'chhavi_hi_kids', pace: 1, pitch: 0.1 },
    ],
  },
  {
    id: 'ramu',
    name: 'Ramu',
    role: 'boy',
    text: 'నాకు తెలుసు! దెయ్యం వచ్చి జడ వేస్తుంది!',
    takes: [
      { speaker: 'charan_te_companion', pace: 1.1, pitch: 0.35 },
      { speaker: 'sravani_te_companion', pace: 1.15, pitch: 0.4 },
      { speaker: 'kunal_hi_kids', pace: 1.05, pitch: 0.2 },
    ],
  },
  {
    id: 'ammamma',
    name: 'Ammamma',
    role: 'grandmother',
    text: 'ఒరేయ్ అల్లరి పిల్లాడా! ఇలా కూర్చోండి, అసలు కథ నేను చెబుతాను.',
    takes: [
      { speaker: 'harika_te_stories_dramatic', pace: 0.82, pitch: -0.2 },
      { speaker: 'kavitha_te_narration', pace: 0.8, pitch: -0.25 },
      { speaker: 'lavanya_te_narration', pace: 0.8, pitch: -0.3 },
    ],
  },
];
