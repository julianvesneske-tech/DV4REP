// DataVolley default code definitions
const DEFAULT_CODES = {
  skills: [
    {
      code: 'S', label: 'Serve',
      evaluations: [
        { code: '=', label: 'Error', shortLabel: 'Err', value: 0, isPoint: false, isError: true },
        { code: '/', label: 'Positive, no attack', shortLabel: 'No Atk', value: 1, isPoint: false, isError: false },
        { code: '-', label: 'Negative, opponent free attack', shortLabel: 'Free', value: 1, isPoint: false, isError: false },
        { code: '!', label: 'OK, no first tempo possible', shortLabel: 'OK', value: 2, isPoint: false, isError: false },
        { code: '+', label: 'Positive, opponent limited attack', shortLabel: 'Pos', value: 3, isPoint: false, isError: false },
        { code: '#', label: 'Ace', shortLabel: 'Ace', value: 4, isPoint: true, isError: false },
      ]
    },
    {
      code: 'R', label: 'Reception',
      evaluations: [
        { code: '=', label: 'Error', shortLabel: 'Err', value: 0, isPoint: false, isError: true },
        { code: '/', label: 'Poor, no attack', shortLabel: 'Poor', value: 0.5, isPoint: false, isError: false },
        { code: '-', label: 'Negative, limited attack', shortLabel: 'Neg', value: 1, isPoint: false, isError: false },
        { code: '!', label: 'OK, no first tempo', shortLabel: 'OK', value: 1.5, isPoint: false, isError: false },
        { code: '+', label: 'Positive', shortLabel: 'Pos', value: 2, isPoint: false, isError: false },
        { code: '#', label: 'Perfect pass', shortLabel: 'Perf', value: 3, isPoint: false, isError: false },
      ]
    },
    {
      code: 'A', label: 'Attack',
      evaluations: [
        { code: '=', label: 'Error', shortLabel: 'Err', value: 0, isPoint: false, isError: true },
        { code: '/', label: 'Blocked', shortLabel: 'Blkd', value: 0, isPoint: false, isError: true },
        { code: '-', label: 'Poor, easily dug', shortLabel: 'Poor', value: 1, isPoint: false, isError: false },
        { code: '!', label: 'Blocked for reattack', shortLabel: 'Reatk', value: 1.5, isPoint: false, isError: false },
        { code: '+', label: 'Positive, good attack', shortLabel: 'Pos', value: 2, isPoint: false, isError: false },
        { code: '#', label: 'Kill', shortLabel: 'Kill', value: 4, isPoint: true, isError: false },
      ]
    },
    {
      code: 'B', label: 'Block',
      evaluations: [
        { code: '=', label: 'Error', shortLabel: 'Err', value: 0, isPoint: false, isError: true },
        { code: '/', label: 'Invasion', shortLabel: 'Inv', value: 0, isPoint: false, isError: false },
        { code: '-', label: 'Poor, opponent replay', shortLabel: 'Poor', value: 1, isPoint: false, isError: false },
        { code: '!', label: 'Poor, opponent replay', shortLabel: 'Touch', value: 1, isPoint: false, isError: false },
        { code: '+', label: 'Positive, block touch', shortLabel: 'Pos', value: 2, isPoint: false, isError: false },
        { code: '#', label: 'Kill block', shortLabel: 'Kill', value: 4, isPoint: true, isError: false },
      ]
    },
    {
      code: 'D', label: 'Dig',
      evaluations: [
        { code: '=', label: 'Error', shortLabel: 'Err', value: 0, isPoint: false, isError: true },
        { code: '/', label: 'Ball back over net', shortLabel: 'Over', value: 0.5, isPoint: false, isError: false },
        { code: '-', label: 'No structured attack', shortLabel: 'Neg', value: 1, isPoint: false, isError: false },
        { code: '!', label: 'OK, no first tempo', shortLabel: 'OK', value: 1.5, isPoint: false, isError: false },
        { code: '+', label: 'Good dig', shortLabel: 'Good', value: 2, isPoint: false, isError: false },
        { code: '#', label: 'Perfect dig', shortLabel: 'Perf', value: 3, isPoint: false, isError: false },
      ]
    },
    {
      code: 'E', label: 'Set',
      evaluations: [
        { code: '=', label: 'Error', shortLabel: 'Err', value: 0, isPoint: false, isError: true },
        { code: '/', label: 'Poor', shortLabel: 'Poor', value: 0.5, isPoint: false, isError: false },
        { code: '-', label: 'Poor', shortLabel: 'Neg', value: 1, isPoint: false, isError: false },
        { code: '!', label: 'OK', shortLabel: 'OK', value: 1.5, isPoint: false, isError: false },
        { code: '+', label: 'Positive', shortLabel: 'Pos', value: 2, isPoint: false, isError: false },
        { code: '#', label: 'Perfect', shortLabel: 'Perf', value: 3, isPoint: false, isError: false },
      ]
    },
    {
      code: 'F', label: 'Freeball',
      evaluations: [
        { code: '=', label: 'Error', shortLabel: 'Err', value: 0, isPoint: false, isError: true },
        { code: '/', label: 'Poor', shortLabel: 'Poor', value: 0.5, isPoint: false, isError: false },
        { code: '-', label: 'OK, only high set', shortLabel: 'Neg', value: 1, isPoint: false, isError: false },
        { code: '!', label: 'OK, no first tempo', shortLabel: 'OK', value: 1.5, isPoint: false, isError: false },
        { code: '+', label: 'Good', shortLabel: 'Good', value: 2, isPoint: false, isError: false },
        { code: '#', label: 'Perfect', shortLabel: 'Perf', value: 3, isPoint: false, isError: false },
      ]
    },
  ],

  // Attack combo system: 1st char = tempo/type, 2nd char = origin zone
  // V = High/slow tempo, G = Medium/faster tempo
  // W = Quick near setter (A-quick, C-quick), C = Quick away from setter (B-shoot, D-slide)
  // Zones: 1-6 front court (split), 0 = zone 3 reverse, 7-9 back row, D = between 7/8, F = between 8/9
  attackCombinations: [
    // High tempo (V) - slow, high-arc sets
    { code: 'V1', label: 'High zone 1', tempo: 'H', description: 'High set to zone 1 (right back)' },
    { code: 'V2', label: 'High zone 2', tempo: 'H', description: 'High set to zone 2 (right front)' },
    { code: 'V3', label: 'High zone 3', tempo: 'H', description: 'High set to zone 3 (center front)' },
    { code: 'V4', label: 'High zone 4', tempo: 'H', description: 'High set to zone 4 (left front)' },
    { code: 'V5', label: 'High zone 5', tempo: 'H', description: 'High set to zone 5 (left back)' },
    { code: 'V6', label: 'High zone 6', tempo: 'H', description: 'High set to zone 6 (center back)' },
    { code: 'V0', label: 'High zone 3 reverse', tempo: 'H', description: 'High reverse set from zone 3' },
    { code: 'V7', label: 'High back-left', tempo: 'H', description: 'High set to back row left (7)' },
    { code: 'V8', label: 'High back-center', tempo: 'H', description: 'High set to back row center (8)' },
    { code: 'V9', label: 'High back-right', tempo: 'H', description: 'High set to back row right (9)' },
    { code: 'VD', label: 'High between 7/8', tempo: 'H', description: 'High set between zones 7 and 8' },
    { code: 'VF', label: 'High between 8/9', tempo: 'H', description: 'High set between zones 8 and 9' },

    // Medium tempo (G) - faster, flatter arc
    { code: 'G1', label: 'Med zone 1', tempo: 'M', description: 'Medium-tempo to zone 1' },
    { code: 'G2', label: 'Med zone 2', tempo: 'M', description: 'Medium-tempo to zone 2' },
    { code: 'G3', label: 'Med zone 3', tempo: 'M', description: 'Medium-tempo to zone 3' },
    { code: 'G4', label: 'Med zone 4', tempo: 'M', description: 'Medium-tempo to zone 4' },
    { code: 'G5', label: 'Med zone 5', tempo: 'M', description: 'Medium-tempo to zone 5' },
    { code: 'G6', label: 'Med zone 6', tempo: 'M', description: 'Medium-tempo to zone 6' },
    { code: 'G0', label: 'Med zone 3 reverse', tempo: 'M', description: 'Medium-tempo reverse from zone 3' },
    { code: 'G7', label: 'Med back-left', tempo: 'M', description: 'Medium-tempo to back row left (7)' },
    { code: 'G8', label: 'Med back-center', tempo: 'M', description: 'Medium-tempo to back row center (8)' },
    { code: 'G9', label: 'Med back-right', tempo: 'M', description: 'Medium-tempo to back row right (9)' },
    { code: 'GD', label: 'Med between 7/8', tempo: 'M', description: 'Medium-tempo between zones 7 and 8' },
    { code: 'GF', label: 'Med between 8/9', tempo: 'M', description: 'Medium-tempo between zones 8 and 9' },

    // Quick near setter (W) - A-quick (front) and C-quick (reverse)
    { code: 'W1', label: 'Quick near zone 1', tempo: 'Q', description: 'Quick attack near setter, zone 1' },
    { code: 'W2', label: 'Quick near zone 2', tempo: 'Q', description: 'Quick attack near setter, zone 2' },
    { code: 'W3', label: 'Quick near zone 3', tempo: 'Q', description: 'Quick attack near setter, zone 3 (A-quick)' },
    { code: 'W4', label: 'Quick near zone 4', tempo: 'Q', description: 'Quick attack near setter, zone 4' },
    { code: 'W5', label: 'Quick near zone 5', tempo: 'Q', description: 'Quick attack near setter, zone 5' },
    { code: 'W6', label: 'Quick near zone 6', tempo: 'Q', description: 'Quick attack near setter, zone 6' },
    { code: 'W0', label: 'Quick near zone 3 rev', tempo: 'Q', description: 'Quick reverse near setter from zone 3 (C-quick)' },
    { code: 'W7', label: 'Quick near back-left', tempo: 'Q', description: 'Quick near setter, back row left (7)' },
    { code: 'W8', label: 'Quick near back-center', tempo: 'Q', description: 'Quick near setter, back row center (8)' },
    { code: 'W9', label: 'Quick near back-right', tempo: 'Q', description: 'Quick near setter, back row right (9)' },

    // Quick away from setter (C) - B-shoot, D-slide
    { code: 'C1', label: 'Quick away zone 1', tempo: 'Q', description: 'Quick attack away from setter, zone 1' },
    { code: 'C2', label: 'Quick away zone 2', tempo: 'Q', description: 'Quick attack away from setter, zone 2 (shoot)' },
    { code: 'C3', label: 'Quick away zone 3', tempo: 'Q', description: 'Quick attack away from setter, zone 3' },
    { code: 'C4', label: 'Quick away zone 4', tempo: 'Q', description: 'Quick attack away from setter, zone 4 (slide)' },
    { code: 'C5', label: 'Quick away zone 5', tempo: 'Q', description: 'Quick attack away from setter, zone 5' },
    { code: 'C6', label: 'Quick away zone 6', tempo: 'Q', description: 'Quick attack away from setter, zone 6' },
    { code: 'C0', label: 'Quick away zone 3 rev', tempo: 'Q', description: 'Quick away from setter, zone 3 reverse' },
    { code: 'C7', label: 'Quick away back-left', tempo: 'Q', description: 'Quick away from setter, back row left (7)' },
    { code: 'C8', label: 'Quick away back-center', tempo: 'Q', description: 'Quick away from setter, back row center (8)' },
    { code: 'C9', label: 'Quick away back-right', tempo: 'Q', description: 'Quick away from setter, back row right (9)' },

    // Special / Other
    { code: 'PP', label: 'No combination', tempo: 'N', description: 'No specific combination' },
  ],

  // Compound code rules: maps skill pairs and how the second action's
  // evaluation maps to the first action's evaluation.
  // Format: { primary: skill, secondary: skill, evalMap: { secondEval -> firstEval } }
  compoundRules: [
    {
      primary: 'S', secondary: 'R', label: 'Serve → Reception',
      // If reception is =, serve is # (ace); if reception is /, serve is +; etc.
      evalMap: { '=': '#', '/': '+', '-': '+', '!': '!', '+': '-', '#': '-' },
      reverseEvalMap: { '#': '=', '+': '/', '!': '!', '-': '#', '/': '-', '=': '=' },
    },
    {
      primary: 'A', secondary: 'B', label: 'Attack → Block',
      // If block is =, attack is # (kill); if block is /, attack is # (block out); etc.
      evalMap: { '=': '#', '/': '#', '-': '+', '!': '+', '+': '-', '#': '/' },
      reverseEvalMap: { '#': '=', '+': '-', '!': '!', '-': '+', '/': '#', '=': '=' },
    },
    {
      primary: 'A', secondary: 'D', label: 'Attack → Dig',
      // If dig result given, infer attack result
      evalMap: { '=': '#', '/': '+', '-': '+', '!': '!', '+': '-', '#': '-' },
      reverseEvalMap: { '#': '=', '+': '/', '!': '!', '-': '#', '/': '-', '=': '=' },
    },
  ],

  serveTypes: [
    { code: 'H', label: 'Hard/Jump serve' },
    { code: 'M', label: 'Float serve' },
    { code: 'Q', label: 'Jump float' },
    { code: 'T', label: 'Topspin' },
    { code: 'N', label: 'No type specified' },
  ],

  zones: [
    { code: 1, label: 'Zone 1 (Back Right)', row: 'back', col: 'right' },
    { code: 2, label: 'Zone 2 (Front Right)', row: 'front', col: 'right' },
    { code: 3, label: 'Zone 3 (Front Center)', row: 'front', col: 'center' },
    { code: 4, label: 'Zone 4 (Front Left)', row: 'front', col: 'left' },
    { code: 5, label: 'Zone 5 (Back Left)', row: 'back', col: 'left' },
    { code: 6, label: 'Zone 6 (Back Center)', row: 'back', col: 'center' },
    { code: 7, label: 'Zone 7 (Front Left deep)', row: 'front', col: 'left' },
    { code: 8, label: 'Zone 8 (Back Center deep)', row: 'back', col: 'center' },
    { code: 9, label: 'Zone 9 (Back Right deep)', row: 'back', col: 'right' },
  ],
};

// Deep clone helper
function getDefaultCodes() {
  return JSON.parse(JSON.stringify(DEFAULT_CODES));
}
