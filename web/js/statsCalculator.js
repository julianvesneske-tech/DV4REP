// Statistics calculator for DataVolley match data (v2)

class StatsCalculator {
  constructor(codeSettings) {
    this.codeSettings = codeSettings || getDefaultCodes();
  }

  /**
   * Calculate all statistics from a match's actions.
   * Returns { home: TeamStats, away: TeamStats }
   */
  calculateMatchStats(match, filters = {}) {
    const actions = this._getFilteredActions(match, filters);

    const homeActions = actions.filter(a => a.team === '*');
    const awayActions = actions.filter(a => a.team === 'a');

    return {
      home: this._calculateTeamStats(homeActions, match.homeTeam),
      away: this._calculateTeamStats(awayActions, match.awayTeam),
    };
  }

  /**
   * Extended filter system supporting: setNumber, homeRotation, awayRotation, team, playerNumber
   */
  _getFilteredActions(match, filters) {
    let actions = [];
    const rallies = match.rallies || [];

    for (const rally of rallies) {
      // Filter by set
      if (filters.setNumber != null && rally.setNumber !== filters.setNumber) continue;

      // Filter by rotation (match either team's rotation)
      if (filters.homeRotation != null && (rally.homeRotation || 1) !== filters.homeRotation) continue;
      if (filters.awayRotation != null && (rally.awayRotation || 1) !== filters.awayRotation) continue;

      for (const action of (rally.actions || [])) {
        // Filter by team
        if (filters.team != null && action.team !== filters.team) continue;

        // Filter by player
        if (filters.playerNumber != null) {
          if (action.playerNumber !== filters.playerNumber || action.team !== filters.team) continue;
        }
        actions.push(action);
      }
    }
    return actions;
  }

  _calculateTeamStats(actions, team) {
    const players = team ? team.players || [] : [];
    const teamStats = {
      teamName: team ? team.name : 'Unknown',
      attack: this._calcSkillStats(actions, 'A'),
      serve: this._calcSkillStats(actions, 'S'),
      reception: this._calcReceptionStats(actions),
      block: this._calcSkillStats(actions, 'B'),
      dig: this._calcSkillStats(actions, 'D'),
      set: this._calcSkillStats(actions, 'E'),
      freeball: this._calcSkillStats(actions, 'F'),
      playerStats: [],
    };

    const playerNumbers = [...new Set(actions.map(a => a.playerNumber))].sort((a, b) => a - b);
    for (const num of playerNumbers) {
      const playerActions = actions.filter(a => a.playerNumber === num);
      const player = players.find(p => p.number === num);
      teamStats.playerStats.push({
        number: num,
        name: player ? player.name : `#${num}`,
        attack: this._calcSkillStats(playerActions, 'A'),
        serve: this._calcSkillStats(playerActions, 'S'),
        reception: this._calcReceptionStats(playerActions),
        block: this._calcSkillStats(playerActions, 'B'),
        dig: this._calcSkillStats(playerActions, 'D'),
        set: this._calcSkillStats(playerActions, 'E'),
        freeball: this._calcSkillStats(playerActions, 'F'),
      });
    }

    return teamStats;
  }

  _calcSkillStats(actions, skillCode) {
    const skillActions = actions.filter(a => a.skill === skillCode);
    const total = skillActions.length;

    const kills = skillActions.filter(a => a.evaluation === '#').length;
    const errors = skillActions.filter(a => a.evaluation === '=' || (skillCode === 'A' && a.evaluation === '/')).length;
    const positive = skillActions.filter(a => a.evaluation === '+').length;
    const negative = skillActions.filter(a => a.evaluation === '-').length;
    const ok = skillActions.filter(a => a.evaluation === '!').length;
    const poor = skillActions.filter(a => a.evaluation === '/').length;

    const stats = { total, kills, errors, positive, negative, ok, poor };

    if (skillCode === 'A') {
      stats.blocked = skillActions.filter(a => a.evaluation === '/').length;
      stats.killPct = total > 0 ? ((kills / total) * 100).toFixed(1) : '0.0';
      stats.errorPct = total > 0 ? ((errors / total) * 100).toFixed(1) : '0.0';
      stats.efficiency = total > 0 ? (((kills - errors) / total) * 100).toFixed(1) : '0.0';
    } else if (skillCode === 'S') {
      stats.aces = kills;
      stats.acePct = total > 0 ? ((kills / total) * 100).toFixed(1) : '0.0';
      stats.errorPct = total > 0 ? ((errors / total) * 100).toFixed(1) : '0.0';
      stats.positivePct = total > 0 ? (((kills + positive) / total) * 100).toFixed(1) : '0.0';
    } else if (skillCode === 'B') {
      stats.soloBlocks = kills;
      stats.blockErrors = errors;
      stats.touches = positive + ok;
    } else if (skillCode === 'D') {
      stats.perfect = kills;
      stats.good = positive;
      stats.digErrors = errors;
    }

    return stats;
  }

  _calcReceptionStats(actions) {
    const recActions = actions.filter(a => a.skill === 'R');
    const total = recActions.length;

    const perfect = recActions.filter(a => a.evaluation === '#').length;
    const positive = recActions.filter(a => a.evaluation === '+').length;
    const ok = recActions.filter(a => a.evaluation === '!').length;
    const negative = recActions.filter(a => a.evaluation === '-').length;
    const poor = recActions.filter(a => a.evaluation === '/').length;
    const errors = recActions.filter(a => a.evaluation === '=').length;

    const totalValue = (perfect * 3) + (positive * 2) + (ok * 1.5) + (negative * 1) + (poor * 0.5);
    const passRating = total > 0 ? (totalValue / total).toFixed(2) : '0.00';
    const positivePct = total > 0 ? (((perfect + positive) / total) * 100).toFixed(1) : '0.0';
    const perfectPct = total > 0 ? ((perfect / total) * 100).toFixed(1) : '0.0';
    const errorPct = total > 0 ? ((errors / total) * 100).toFixed(1) : '0.0';

    return { total, perfect, positive, ok, negative, poor, errors, passRating, positivePct, perfectPct, errorPct };
  }

  // ==================== NEW: ATTACK COMBO BREAKDOWN ====================
  calculateAttackComboBreakdown(match, filters = {}) {
    const actions = this._getFilteredActions(match, filters);
    const comboMap = {};

    for (const action of actions) {
      if (action.skill !== 'A') continue;
      const combo = action.type || 'PP';
      if (!comboMap[combo]) {
        comboMap[combo] = { code: combo, total: 0, kills: 0, errors: 0, blocked: 0 };
      }
      comboMap[combo].total++;
      if (action.evaluation === '#') comboMap[combo].kills++;
      if (action.evaluation === '=' || action.evaluation === '/') comboMap[combo].errors++;
      if (action.evaluation === '/') comboMap[combo].blocked++;
    }

    return Object.values(comboMap).map(c => ({
      ...c,
      killPct: c.total > 0 ? ((c.kills / c.total) * 100).toFixed(1) : '0.0',
      efficiency: c.total > 0 ? (((c.kills - c.errors) / c.total) * 100).toFixed(1) : '0.0',
    })).sort((a, b) => b.total - a.total);
  }

  // ==================== NEW: SERVE TYPE BREAKDOWN ====================
  calculateServeTypeBreakdown(match, filters = {}) {
    const actions = this._getFilteredActions(match, filters);
    const typeMap = {};

    for (const action of actions) {
      if (action.skill !== 'S') continue;
      const type = action.type || 'N';
      if (!typeMap[type]) {
        typeMap[type] = { code: type, total: 0, aces: 0, errors: 0, positive: 0 };
      }
      typeMap[type].total++;
      if (action.evaluation === '#') typeMap[type].aces++;
      if (action.evaluation === '=') typeMap[type].errors++;
      if (action.evaluation === '+') typeMap[type].positive++;
    }

    return Object.values(typeMap).map(t => ({
      ...t,
      acePct: t.total > 0 ? ((t.aces / t.total) * 100).toFixed(1) : '0.0',
      errorPct: t.total > 0 ? ((t.errors / t.total) * 100).toFixed(1) : '0.0',
    })).sort((a, b) => b.total - a.total);
  }

  // ==================== NEW: ZONE ANALYSIS ====================
  calculateZoneAnalysis(match, skill, filters = {}) {
    const actions = this._getFilteredActions(match, filters);
    const zoneMap = {};

    for (const action of actions) {
      if (action.skill !== skill) continue;
      const zone = action.startZone || 0;
      if (!zoneMap[zone]) {
        zoneMap[zone] = { zone, total: 0, kills: 0, errors: 0 };
      }
      zoneMap[zone].total++;
      if (action.evaluation === '#') zoneMap[zone].kills++;
      if (action.evaluation === '=' || action.evaluation === '/') zoneMap[zone].errors++;
    }

    return Object.values(zoneMap).map(z => ({
      ...z,
      killPct: z.total > 0 ? ((z.kills / z.total) * 100).toFixed(1) : '0.0',
      efficiency: z.total > 0 ? (((z.kills - z.errors) / z.total) * 100).toFixed(1) : '0.0',
    })).sort((a, b) => a.zone - b.zone);
  }

  // ==================== NEW: PER-ROTATION STATS ====================
  calculatePerRotationStats(match, teamKey, filters = {}) {
    const results = [];
    for (let rot = 1; rot <= 6; rot++) {
      const rotFilters = { ...filters };
      if (teamKey === '*') rotFilters.homeRotation = rot;
      else rotFilters.awayRotation = rot;

      const actions = this._getFilteredActions(match, rotFilters).filter(a => a.team === teamKey);

      results.push({
        rotation: rot,
        attack: this._calcSkillStats(actions, 'A'),
        serve: this._calcSkillStats(actions, 'S'),
        reception: this._calcReceptionStats(actions),
        block: this._calcSkillStats(actions, 'B'),
        sideout: this._calcSideoutPct(match, teamKey, rot, filters),
      });
    }
    return results;
  }

  _calcSideoutPct(match, teamKey, rotation, filters) {
    const rallies = (match.rallies || []).filter(r => {
      if (filters.setNumber != null && r.setNumber !== filters.setNumber) return false;
      const rot = teamKey === '*' ? (r.homeRotation || 1) : (r.awayRotation || 1);
      return rot === rotation && r.servingTeam !== teamKey; // team was receiving
    });
    const completed = rallies.filter(r => r.pointWonBy !== null);
    const won = completed.filter(r => r.pointWonBy === teamKey).length;
    const total = completed.length;
    return {
      won,
      total,
      pct: total > 0 ? ((won / total) * 100).toFixed(1) : '0.0',
    };
  }

  // ==================== SUMMARY & EXPORT ====================
  generateSummaryText(matchStats) {
    let text = '';
    for (const side of ['home', 'away']) {
      const s = matchStats[side];
      text += `=== ${s.teamName} ===\n\n`;
      text += `ATTACK: ${s.attack.total} attempts, ${s.attack.kills} kills (${s.attack.killPct}%), ${s.attack.errors} errors, Eff: ${s.attack.efficiency}%\n`;
      text += `SERVE: ${s.serve.total} attempts, ${s.serve.aces} aces (${s.serve.acePct}%), ${s.serve.errors} errors\n`;
      text += `RECEPTION: ${s.reception.total} attempts, Rating: ${s.reception.passRating}, ${s.reception.positivePct}% positive, ${s.reception.errors} errors\n`;
      text += `BLOCK: ${s.block.total} attempts, ${s.block.soloBlocks} kill blocks, ${s.block.blockErrors} errors\n`;
      text += `DIG: ${s.dig.total} attempts, ${s.dig.perfect} perfect, ${s.dig.digErrors} errors\n\n`;

      text += 'Player Stats:\n';
      text += 'No.  Name             Atk K/E/T  K%     Srv A/E/T  R   Rtg   Blk  Dig\n';
      text += '-'.repeat(80) + '\n';

      for (const p of s.playerStats) {
        const atk = `${p.attack.kills}/${p.attack.errors}/${p.attack.total}`;
        const srv = `${p.serve.aces}/${p.serve.errors}/${p.serve.total}`;
        text += `${String(p.number).padStart(3)} ${p.name.padEnd(17)}${atk.padEnd(10)} ${p.attack.killPct.padStart(5)}%  ${srv.padEnd(10)} ${String(p.reception.total).padStart(3)} ${p.reception.passRating.padStart(5)} ${String(p.block.soloBlocks).padStart(4)} ${String(p.dig.total).padStart(4)}\n`;
      }
      text += '\n';
    }
    return text;
  }

  toCSV(matchStats) {
    let csv = 'Team,Player No,Player Name,Atk Total,Atk Kills,Atk Errors,Atk Kill%,Atk Eff%,Srv Total,Srv Aces,Srv Errors,Srv Ace%,Rec Total,Rec Perfect,Rec Positive,Rec Errors,Rec Rating,Blk Total,Blk Kills,Blk Errors,Dig Total,Dig Perfect,Dig Errors\n';

    for (const side of ['home', 'away']) {
      const s = matchStats[side];
      for (const p of s.playerStats) {
        csv += `${s.teamName},${p.number},${p.name},`;
        csv += `${p.attack.total},${p.attack.kills},${p.attack.errors},${p.attack.killPct},${p.attack.efficiency},`;
        csv += `${p.serve.total},${p.serve.aces},${p.serve.errors},${p.serve.acePct},`;
        csv += `${p.reception.total},${p.reception.perfect},${p.reception.positive},${p.reception.errors},${p.reception.passRating},`;
        csv += `${p.block.total},${p.block.soloBlocks},${p.block.blockErrors},`;
        csv += `${p.dig.total},${p.dig.perfect},${p.dig.digErrors}\n`;
      }
    }
    return csv;
  }
}
