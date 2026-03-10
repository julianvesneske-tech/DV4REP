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

  attackCombinations: [
    // High ball (V) - tempo: High
    { code: 'V0', label: 'High right antenna', tempo: 'H', description: 'High set to right antenna (zone 2)' },
    { code: 'V1', label: 'High right', tempo: 'H', description: 'High set to right side (zone 1)' },
    { code: 'V2', label: 'High right-center', tempo: 'H', description: 'High set right-center (zone 2)' },
    { code: 'V3', label: 'High center', tempo: 'H', description: 'High set to center (zone 3)' },
    { code: 'V4', label: 'High left-center', tempo: 'H', description: 'High set left-center (zone 4)' },
    { code: 'V5', label: 'High outside', tempo: 'H', description: 'High set to outside/left (zone 4)' },
    { code: 'V6', label: 'High left antenna', tempo: 'H', description: 'High set to left antenna (zone 4)' },
    { code: 'V8', label: 'High back row', tempo: 'H', description: 'High set to back row' },
    { code: 'V9', label: 'High back right', tempo: 'H', description: 'High set to back right' },

    // Quick/First tempo (X) - tempo: Quick
    { code: 'X1', label: 'Quick in front', tempo: 'Q', description: 'Quick set in front of setter' },
    { code: 'X2', label: 'Quick behind', tempo: 'Q', description: 'Quick set behind setter' },
    { code: 'X5', label: 'Go / fast 4', tempo: 'Q', description: 'Fast-tempo set to position 4' },
    { code: 'X6', label: 'Fast back row left', tempo: 'Q', description: 'Fast set to back row left' },
    { code: 'X7', label: 'Sette / 7', tempo: 'Q', description: 'Seven set in front' },
    { code: 'X8', label: 'Fast back row center', tempo: 'Q', description: 'Fast set to back row center' },
    { code: 'X9', label: 'Fast back row right', tempo: 'Q', description: 'Fast set to back row right' },
    { code: 'XP', label: 'Pipe', tempo: 'Q', description: 'Back-row middle attack (pipe)' },
    { code: 'XD', label: 'D-pipe', tempo: 'Q', description: 'Back-row D attack' },

    // Medium tempo (G)
    { code: 'G0', label: 'Medium right antenna', tempo: 'M', description: 'Medium-tempo to right antenna' },
    { code: 'G2', label: 'Medium right', tempo: 'M', description: 'Medium-tempo to right' },
    { code: 'G3', label: 'Medium center', tempo: 'M', description: 'Medium-tempo to center' },
    { code: 'G4', label: 'Medium left', tempo: 'M', description: 'Medium-tempo to left' },
    { code: 'G5', label: 'Medium outside', tempo: 'M', description: 'Medium-tempo to outside' },
    { code: 'G6', label: 'Medium left antenna', tempo: 'M', description: 'Medium-tempo to left antenna' },
    { code: 'G8', label: 'Medium back center', tempo: 'M', description: 'Medium-tempo to back row center' },
    { code: 'G9', label: 'Medium back right', tempo: 'M', description: 'Medium-tempo to back row right' },

    // Slide/combination (C)
    { code: 'CF', label: 'Slide', tempo: 'U', description: 'Slide attack' },
    { code: 'C0', label: 'Slide right', tempo: 'U', description: 'Slide to right side' },
    { code: 'C2', label: 'Back-one', tempo: 'U', description: 'Back-one middle attack' },
    { code: 'C3', label: 'Quick-one', tempo: 'U', description: 'Quick-one middle attack' },
    { code: 'C4', label: 'Shoot-gap', tempo: 'U', description: 'Shoot-gap middle attack' },
    { code: 'C5', label: 'C-5', tempo: 'U', description: 'Combination set position 5' },
    { code: 'C6', label: 'Tandem', tempo: 'U', description: 'Tandem attack' },

    // Other
    { code: 'VC', label: 'Overpass attack', tempo: 'O', description: 'Attack on overpass' },
    { code: 'VV', label: 'Setter attack', tempo: 'O', description: 'Setter dump/attack' },
    { code: 'VD', label: 'Dig attack', tempo: 'O', description: 'Attack off a dig' },
    { code: 'PP', label: 'No combination', tempo: 'N', description: 'No specific combination' },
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
