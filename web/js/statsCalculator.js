// Statistics calculator for DataVolley match data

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

  _getFilteredActions(match, filters) {
    let actions = [];
    const rallies = match.rallies || [];

    for (const rally of rallies) {
      // Filter by set
      if (filters.setNumber !== undefined && filters.setNumber !== null && rally.setNumber !== filters.setNumber) {
        continue;
      }
      for (const action of (rally.actions || [])) {
        // Filter by player
        if (filters.playerNumber !== undefined && filters.playerNumber !== null) {
          if (action.playerNumber !== filters.playerNumber || action.team !== filters.team) {
            continue;
          }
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

    // Per-player stats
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

    const stats = {
      total,
      kills,
      errors,
      positive,
      negative,
      ok,
      poor,
    };

    // Skill-specific derived stats
    if (skillCode === 'A') {
      // Attack
      stats.blocked = skillActions.filter(a => a.evaluation === '/').length;
      stats.killPct = total > 0 ? ((kills / total) * 100).toFixed(1) : '0.0';
      stats.errorPct = total > 0 ? ((errors / total) * 100).toFixed(1) : '0.0';
      stats.efficiency = total > 0 ? (((kills - errors) / total) * 100).toFixed(1) : '0.0';
    } else if (skillCode === 'S') {
      // Serve
      stats.aces = kills;
      stats.acePct = total > 0 ? ((kills / total) * 100).toFixed(1) : '0.0';
      stats.errorPct = total > 0 ? ((errors / total) * 100).toFixed(1) : '0.0';
      stats.positivePct = total > 0 ? (((kills + positive) / total) * 100).toFixed(1) : '0.0';
    } else if (skillCode === 'B') {
      // Block
      stats.soloBlocks = kills;
      stats.blockErrors = errors;
      stats.touches = positive + ok;
    } else if (skillCode === 'D') {
      // Dig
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

    // Pass rating: weighted average on 0-3 scale
    // # = 3, + = 2, ! = 1.5, - = 1, / = 0.5, = = 0
    const totalValue = (perfect * 3) + (positive * 2) + (ok * 1.5) + (negative * 1) + (poor * 0.5) + (errors * 0);
    const passRating = total > 0 ? (totalValue / total).toFixed(2) : '0.00';

    // Positive percentage (# and +)
    const positivePct = total > 0 ? (((perfect + positive) / total) * 100).toFixed(1) : '0.0';
    const perfectPct = total > 0 ? ((perfect / total) * 100).toFixed(1) : '0.0';
    const errorPct = total > 0 ? ((errors / total) * 100).toFixed(1) : '0.0';

    return {
      total,
      perfect,
      positive,
      ok,
      negative,
      poor,
      errors,
      passRating,
      positivePct,
      perfectPct,
      errorPct,
    };
  }

  /**
   * Generate a summary text of match statistics.
   */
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

  /**
   * Export stats to CSV format.
   */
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
