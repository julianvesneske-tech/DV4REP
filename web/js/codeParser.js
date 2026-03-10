// DataVolley code parser
// Parses raw code strings like "*19AX5#" into structured Action objects

class CodeParser {
  constructor(codeSettings) {
    this.codeSettings = codeSettings || getDefaultCodes();
  }

  updateSettings(codeSettings) {
    this.codeSettings = codeSettings;
  }

  /**
   * Parse a raw DataVolley code string into a structured action object.
   * Format: [team][player#][skill][type/combo][evaluation][startZone][endZone]
   * Examples:
   *   *19AX5#    -> Home team, player 19, Attack, X5 combo, Kill
   *   a07SH=     -> Away team, player 7, Serve, Hard, Error
   *   *11R#+     -> Home team, player 11, Reception, no type, Positive
   *   a03BX1#    -> Away team, player 3, Block on X1, Kill block
   */
  parse(rawCode) {
    if (!rawCode || rawCode.length < 4) {
      return { valid: false, error: 'Code too short (minimum 4 characters)', raw: rawCode };
    }

    const result = {
      valid: true,
      raw: rawCode,
      team: null,
      playerNumber: null,
      skill: null,
      skillLabel: null,
      type: null,
      typeLabel: null,
      evaluation: null,
      evaluationLabel: null,
      startZone: null,
      endZone: null,
      error: null,
    };

    let pos = 0;

    // 1. Parse team identifier
    const teamChar = rawCode[pos];
    if (teamChar === '*') {
      result.team = '*';
    } else if (teamChar === 'a') {
      result.team = 'a';
    } else {
      return { valid: false, error: `Invalid team identifier "${teamChar}". Use * for home, a for away.`, raw: rawCode };
    }
    pos++;

    // 2. Parse player number (2 digits)
    const playerStr = rawCode.substring(pos, pos + 2);
    if (!/^\d{2}$/.test(playerStr)) {
      return { valid: false, error: `Invalid player number "${playerStr}". Use 2 digits (01-99).`, raw: rawCode };
    }
    result.playerNumber = parseInt(playerStr, 10);
    pos += 2;

    // 3. Parse skill code (single letter)
    if (pos >= rawCode.length) {
      return { valid: false, error: 'Missing skill code.', raw: rawCode };
    }
    const skillChar = rawCode[pos].toUpperCase();
    const skillDef = this.codeSettings.skills.find(s => s.code === skillChar);
    if (!skillDef) {
      return { valid: false, error: `Unknown skill code "${skillChar}". Valid: S, R, A, B, D, E, F.`, raw: rawCode };
    }
    result.skill = skillChar;
    result.skillLabel = skillDef.label;
    pos++;

    // 4. Parse remaining characters: type/combo + evaluation + zones
    const remaining = rawCode.substring(pos);

    // Try to find evaluation character - it's one of: # + ! - / =
    const evalChars = ['#', '+', '!', '-', '/', '='];

    // Find the first evaluation character in the remaining string
    let evalIndex = -1;
    for (let i = 0; i < remaining.length; i++) {
      if (evalChars.includes(remaining[i])) {
        evalIndex = i;
        break;
      }
    }

    if (evalIndex === -1) {
      return { valid: false, error: 'Missing evaluation code (#, +, !, -, /, =).', raw: rawCode };
    }

    // Everything before the eval char is the type/combo
    const typeStr = remaining.substring(0, evalIndex);
    const evalChar = remaining[evalIndex];
    const afterEval = remaining.substring(evalIndex + 1);

    // Set the type/combo
    if (typeStr.length > 0) {
      result.type = typeStr.toUpperCase();
      // Look up the label
      if (skillChar === 'A' || skillChar === 'B') {
        const combo = this.codeSettings.attackCombinations.find(c => c.code === result.type);
        if (combo) {
          result.typeLabel = combo.label;
        } else {
          result.typeLabel = result.type;
        }
      } else if (skillChar === 'S') {
        const st = this.codeSettings.serveTypes.find(s => s.code === result.type);
        if (st) {
          result.typeLabel = st.label;
        } else {
          result.typeLabel = result.type;
        }
      } else {
        result.typeLabel = result.type;
      }
    }

    // Set the evaluation
    result.evaluation = evalChar;
    const evalDef = skillDef.evaluations.find(e => e.code === evalChar);
    if (evalDef) {
      result.evaluationLabel = evalDef.label;
    } else {
      result.evaluationLabel = evalChar;
    }

    // Parse zones from after evaluation (optional, 1-2 digits)
    if (afterEval.length >= 1) {
      const z1 = parseInt(afterEval[0], 10);
      if (!isNaN(z1) && z1 >= 1 && z1 <= 9) {
        result.startZone = z1;
      }
    }
    if (afterEval.length >= 2) {
      const z2 = parseInt(afterEval[1], 10);
      if (!isNaN(z2) && z2 >= 1 && z2 <= 9) {
        result.endZone = z2;
      }
    }

    return result;
  }

  /**
   * Build a code string from structured parts.
   */
  buildCode(team, playerNumber, skill, type, evaluation, startZone, endZone) {
    let code = team;
    code += String(playerNumber).padStart(2, '0');
    code += skill;
    if (type) code += type;
    code += evaluation;
    if (startZone) code += startZone;
    if (endZone) code += endZone;
    return code;
  }

  /**
   * Get a human-readable description of a parsed action.
   */
  describe(action) {
    if (!action.valid) return action.error;

    const teamName = action.team === '*' ? 'Home' : 'Away';
    let desc = `${teamName} #${action.playerNumber} ${action.skillLabel}`;
    if (action.typeLabel) desc += ` (${action.typeLabel})`;
    desc += ` - ${action.evaluationLabel}`;
    if (action.startZone) desc += ` from zone ${action.startZone}`;
    if (action.endZone) desc += ` to zone ${action.endZone}`;
    return desc;
  }

  /**
   * Validate a code against the current match rosters.
   */
  validateAgainstRosters(action, homeTeam, awayTeam) {
    if (!action.valid) return action;

    const team = action.team === '*' ? homeTeam : awayTeam;
    if (team && team.players) {
      const player = team.players.find(p => p.number === action.playerNumber);
      if (!player) {
        return {
          ...action,
          warning: `Player #${action.playerNumber} not found in ${action.team === '*' ? 'home' : 'away'} roster.`,
        };
      }
    }
    return action;
  }

  /**
   * Determine if this action results in a point for the acting team.
   */
  isPointForTeam(action) {
    if (!action.valid) return false;
    const skillDef = this.codeSettings.skills.find(s => s.code === action.skill);
    if (!skillDef) return false;
    const evalDef = skillDef.evaluations.find(e => e.code === action.evaluation);
    return evalDef ? evalDef.isPoint : false;
  }

  /**
   * Determine if this action results in a point for the opposing team (error).
   */
  isErrorPoint(action) {
    if (!action.valid) return false;
    const skillDef = this.codeSettings.skills.find(s => s.code === action.skill);
    if (!skillDef) return false;
    const evalDef = skillDef.evaluations.find(e => e.code === action.evaluation);
    return evalDef ? evalDef.isError : false;
  }
}
