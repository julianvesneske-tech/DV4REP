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
  parse(rawCode, options) {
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
      // In compound mode, allow missing eval (it will be inferred)
      if (options && options.allowMissingEval) {
        // Everything remaining is the type/combo
        if (remaining.length > 0) {
          result.type = remaining.toUpperCase();
          if (skillChar === 'A' || skillChar === 'B') {
            const combo = this.codeSettings.attackCombinations.find(c => c.code === result.type);
            result.typeLabel = combo ? combo.label : result.type;
          } else if (skillChar === 'S') {
            const st = this.codeSettings.serveTypes.find(s => s.code === result.type);
            result.typeLabel = st ? st.label : result.type;
          } else {
            result.typeLabel = result.type;
          }
        }
        return result;
      }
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
    if (evaluation) code += evaluation;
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
    if (action.evaluationLabel) desc += ` - ${action.evaluationLabel}`;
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

  /**
   * Parse a compound code (two actions linked with a dot).
   * Format: [team][player#][skill][type][eval][zones].[player#][eval]
   *
   * The dot separates the primary action from a shorthand for the
   * corresponding opposing-team action. The second half auto-fills
   * the opposing team, infers the linked skill, and maps evaluations.
   *
   * Examples:
   *   *01SQ16.05=   -> Home #1 serve jump to zone 6 + Away #5 reception error (serve becomes ace)
   *   *08AV6#.09/   -> Home #8 attack high-6 kill + Away #9 block poor (block out)
   *   *08AV6.09D+   -> Home #8 attack high-6 + Away #9 dig good (attack becomes negative)
   *
   * Returns { compound: true, primary: Action, secondary: Action } or
   *         { compound: false, action: Action } for non-compound codes.
   */
  parseCompound(rawCode) {
    if (!rawCode || !rawCode.includes('.')) {
      return { compound: false, action: this.parse(rawCode) };
    }

    const dotIndex = rawCode.indexOf('.');
    const primaryRaw = rawCode.substring(0, dotIndex);
    const secondaryRaw = rawCode.substring(dotIndex + 1);

    // Parse the primary action (allow missing eval — it may be inferred from secondary)
    const primary = this.parse(primaryRaw, { allowMissingEval: true });
    if (!primary.valid) {
      return { compound: false, action: primary };
    }

    // Determine the opposing team
    const opposingTeam = primary.team === '*' ? 'a' : '*';

    // Parse the secondary shorthand: [player##][skill?][eval] or [player##][eval]
    // The secondary part can be just player# + eval, or player# + skill + type + eval
    const secondary = this._parseSecondary(secondaryRaw, primary, opposingTeam);
    if (!secondary.valid) {
      return { compound: false, action: { valid: false, error: secondary.error, raw: rawCode } };
    }

    // Apply compound eval mapping: adjust primary eval based on secondary eval
    const rule = this._findCompoundRule(primary.skill, secondary.skill);
    if (rule) {
      // If primary has no explicit eval yet, infer from secondary
      const mappedPrimaryEval = rule.evalMap[secondary.evaluation];
      if (mappedPrimaryEval && !this._hasExplicitEval(primaryRaw)) {
        primary.evaluation = mappedPrimaryEval;
        const skillDef = this.codeSettings.skills.find(s => s.code === primary.skill);
        if (skillDef) {
          const evalDef = skillDef.evaluations.find(e => e.code === mappedPrimaryEval);
          if (evalDef) primary.evaluationLabel = evalDef.label;
        }
      }
      // If secondary has no explicit eval, infer from primary
      if (!this._hasExplicitEvalSecondary(secondaryRaw, secondary.skill)) {
        const mappedSecondaryEval = rule.reverseEvalMap[primary.evaluation];
        if (mappedSecondaryEval) {
          secondary.evaluation = mappedSecondaryEval;
          const skillDef = this.codeSettings.skills.find(s => s.code === secondary.skill);
          if (skillDef) {
            const evalDef = skillDef.evaluations.find(e => e.code === mappedSecondaryEval);
            if (evalDef) secondary.evaluationLabel = evalDef.label;
          }
        }
      }
    }

    // Rebuild raw codes for display (primary may have gained an eval via inference)
    primary.raw = this.buildCode(
      primary.team, primary.playerNumber, primary.skill,
      primary.type, primary.evaluation, primary.startZone, primary.endZone
    );
    secondary.raw = this.buildCode(
      secondary.team, secondary.playerNumber, secondary.skill,
      secondary.type, secondary.evaluation, secondary.startZone, secondary.endZone
    );

    return { compound: true, primary, secondary };
  }

  /**
   * Parse the shorthand secondary part of a compound code.
   * Accepts formats:
   *   05=         -> player 05, eval = (skill inferred from compound rule)
   *   05R=        -> player 05, Reception, eval =
   *   05D46+      -> player 05, Dig, zones 4->6, eval +
   */
  _parseSecondary(raw, primary, opposingTeam) {
    if (!raw || raw.length < 2) {
      return { valid: false, error: 'Compound secondary too short. Need at least player# + eval.' };
    }

    const result = {
      valid: true,
      raw: raw,
      team: opposingTeam,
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
    const evalChars = ['#', '+', '!', '-', '/', '='];

    // Parse player number (2 digits)
    const playerStr = raw.substring(pos, pos + 2);
    if (/^\d{2}$/.test(playerStr)) {
      result.playerNumber = parseInt(playerStr, 10);
      pos += 2;
    } else if (/^\d$/.test(raw[pos]) && evalChars.includes(raw[pos + 1] || '')) {
      // Single digit player shorthand not supported, need 2 digits
      return { valid: false, error: 'Player number must be 2 digits (e.g. 05).' };
    } else {
      return { valid: false, error: `Invalid player number "${playerStr}" in compound secondary.` };
    }

    // Check if next char is a skill letter
    const remaining = raw.substring(pos);
    let skillChar = null;

    if (remaining.length > 0 && /^[A-Za-z]$/.test(remaining[0]) && !evalChars.includes(remaining[0])) {
      skillChar = remaining[0].toUpperCase();
      // Check it's a valid skill
      const skillDef = this.codeSettings.skills.find(s => s.code === skillChar);
      if (skillDef) {
        result.skill = skillChar;
        result.skillLabel = skillDef.label;
        pos += 1;
      }
    }

    // If no skill specified, infer from compound rule
    if (!result.skill) {
      const rule = this._findCompoundRuleByPrimary(primary.skill);
      if (rule) {
        result.skill = rule.secondary;
        const skillDef = this.codeSettings.skills.find(s => s.code === rule.secondary);
        if (skillDef) result.skillLabel = skillDef.label;
      } else {
        return { valid: false, error: `No compound rule for skill "${primary.skill}".` };
      }
    }

    // Parse remaining: optional type + eval + optional zones
    const afterSkill = raw.substring(pos);

    // For block (B), auto-set type to match attack combo from primary
    if (result.skill === 'B' && primary.type) {
      result.type = primary.type;
      result.typeLabel = primary.typeLabel;
    }

    // Find eval char in remaining
    let evalIndex = -1;
    for (let i = 0; i < afterSkill.length; i++) {
      if (evalChars.includes(afterSkill[i])) {
        evalIndex = i;
        break;
      }
    }

    if (evalIndex >= 0) {
      result.evaluation = afterSkill[evalIndex];
      const skillDef = this.codeSettings.skills.find(s => s.code === result.skill);
      if (skillDef) {
        const evalDef = skillDef.evaluations.find(e => e.code === result.evaluation);
        if (evalDef) result.evaluationLabel = evalDef.label;
      }

      // Zones after eval
      const afterEval = afterSkill.substring(evalIndex + 1);
      if (afterEval.length >= 1) {
        const z1 = parseInt(afterEval[0], 10);
        if (!isNaN(z1) && z1 >= 1 && z1 <= 9) result.startZone = z1;
      }
      if (afterEval.length >= 2) {
        const z2 = parseInt(afterEval[1], 10);
        if (!isNaN(z2) && z2 >= 1 && z2 <= 9) result.endZone = z2;
      }
    }
    // Zones before eval (e.g., 05D46+)
    else {
      // No eval found at all — compound might just be player# with no eval
      // In that case the eval will be inferred by the mapping
      result.evaluation = null;
    }

    // If dig/reception, try to pick up zones before the eval
    if (evalIndex > 0 && result.skill !== 'B') {
      const beforeEval = afterSkill.substring(0, evalIndex);
      if (beforeEval.length >= 1) {
        const z1 = parseInt(beforeEval[0], 10);
        if (!isNaN(z1) && z1 >= 1 && z1 <= 9) result.startZone = z1;
      }
      if (beforeEval.length >= 2) {
        const z2 = parseInt(beforeEval[1], 10);
        if (!isNaN(z2) && z2 >= 1 && z2 <= 9) result.endZone = z2;
      }
    }

    return result;
  }

  _findCompoundRule(primarySkill, secondarySkill) {
    const rules = this.codeSettings.compoundRules || [];
    return rules.find(r => r.primary === primarySkill && r.secondary === secondarySkill);
  }

  _findCompoundRuleByPrimary(primarySkill) {
    const rules = this.codeSettings.compoundRules || [];
    return rules.find(r => r.primary === primarySkill);
  }

  _hasExplicitEval(rawCode) {
    // Check if the primary raw code already contains an explicit evaluation
    const evalChars = ['#', '+', '!', '-', '/', '='];
    // After team(1) + player(2) + skill(1) = position 4 minimum
    for (let i = 4; i < rawCode.length; i++) {
      if (evalChars.includes(rawCode[i])) return true;
    }
    return false;
  }

  _hasExplicitEvalSecondary(raw, skill) {
    const evalChars = ['#', '+', '!', '-', '/', '='];
    // After player(2) and optional skill(1)
    const start = skill ? 2 : 2;
    for (let i = start; i < raw.length; i++) {
      if (evalChars.includes(raw[i])) return true;
    }
    return false;
  }

  /**
   * Describe a compound code pair.
   */
  describeCompound(primary, secondary) {
    return this.describe(primary) + '  →  ' + this.describe(secondary);
  }
}
