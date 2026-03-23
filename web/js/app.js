// DataVolley Scout - Main Application (v2)

(function () {
  'use strict';

  // ==================== STATE ====================
  const state = {
    currentScreen: 'home',
    currentMatch: null,
    matches: [],
    codeSettings: getDefaultCodes(),
    // Live coding state
    currentSet: 1,
    currentRally: null,
    selectedCodeIndex: -1,
    servingTeam: '*',
    homeRotation: 1,
    awayRotation: 1,
  };

  const parser = new CodeParser(state.codeSettings);
  const calculator = new StatsCalculator(state.codeSettings);

  // ==================== API HELPERS ====================
  async function apiCall(method, ...args) {
    if (window.pywebview && window.pywebview.api) {
      const result = await window.pywebview.api[method](...args);
      return JSON.parse(result);
    }
    return localStorageFallback(method, ...args);
  }

  function localStorageFallback(method, ...args) {
    const key = 'dv_matches';
    let matches = JSON.parse(localStorage.getItem(key) || '{}');

    switch (method) {
      case 'save_match': {
        const match = JSON.parse(args[0]);
        if (!match.id) match.id = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString();
        match.lastModified = new Date().toISOString();
        matches[match.id] = match;
        localStorage.setItem(key, JSON.stringify(matches));
        return { success: true, id: match.id };
      }
      case 'load_match': {
        const m = matches[args[0]];
        return m ? { success: true, match: m } : { success: false, error: 'Not found' };
      }
      case 'list_matches': {
        const list = Object.values(matches).map(m => ({
          id: m.id,
          date: m.date || '',
          homeTeam: m.homeTeam?.name || 'Unknown',
          awayTeam: m.awayTeam?.name || 'Unknown',
          lastModified: m.lastModified || '',
          sets: m.sets || [],
        }));
        list.sort((a, b) => (b.lastModified || '').localeCompare(a.lastModified || ''));
        return { success: true, matches: list };
      }
      case 'delete_match': {
        delete matches[args[0]];
        localStorage.setItem(key, JSON.stringify(matches));
        return { success: true };
      }
      case 'save_code_settings': {
        localStorage.setItem('dv_code_settings', args[0]);
        return { success: true };
      }
      case 'load_code_settings': {
        const s = localStorage.getItem('dv_code_settings');
        return { success: true, settings: s ? JSON.parse(s) : null };
      }
      default:
        return { success: false, error: 'Unknown method' };
    }
  }

  // ==================== TOAST NOTIFICATIONS ====================
  function showToast(message, type = 'info') {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  // ==================== NAVIGATION ====================
  function navigateTo(screen) {
    state.currentScreen = screen;
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.screen === screen);
    });

    const hasMatch = !!state.currentMatch;
    document.querySelector('[data-screen="setup"]').style.display = hasMatch ? '' : 'none';
    document.querySelector('[data-screen="coding"]').style.display = hasMatch ? '' : 'none';
    document.querySelector('[data-screen="stats"]').style.display = hasMatch ? '' : 'none';

    const indicator = document.getElementById('match-indicator');
    if (hasMatch) {
      indicator.textContent = `${state.currentMatch.homeTeam.name} vs ${state.currentMatch.awayTeam.name}`;
    } else {
      indicator.textContent = '';
    }

    renderScreen();
  }

  function renderScreen() {
    const main = document.getElementById('main-content');
    switch (state.currentScreen) {
      case 'home': renderHomeScreen(main); break;
      case 'setup': renderSetupScreen(main); break;
      case 'coding': renderCodingScreen(main); break;
      case 'stats': renderStatsScreen(main); break;
      case 'settings': renderSettingsScreen(main); break;
    }
  }

  // ==================== HOME SCREEN ====================
  async function renderHomeScreen(container) {
    const result = await apiCall('list_matches');
    const matches = result.success ? result.matches : [];
    state.matches = matches;

    container.innerHTML = `
      <div class="home-container">
        <div class="home-header">
          <h2>Matches</h2>
          <button class="btn btn-primary" id="new-match-btn">+ New Match</button>
        </div>
        ${matches.length === 0 ? `
          <div class="empty-state">
            <h3>No matches yet</h3>
            <p>Click "New Match" to start scouting a volleyball match.</p>
          </div>
        ` : `
          <div class="match-list">
            ${matches.map(m => `
              <div class="match-card" data-id="${m.id}">
                <div class="match-card-info">
                  <div class="match-card-teams">${esc(m.homeTeam)} vs ${esc(m.awayTeam)}</div>
                  <div class="match-card-date">${m.date ? new Date(m.date).toLocaleDateString() : 'No date'} ${m.lastModified ? '- Last modified: ' + new Date(m.lastModified).toLocaleString() : ''}</div>
                </div>
                <div class="match-card-score">
                  ${(m.sets || []).filter(s => s.winner === '*').length} - ${(m.sets || []).filter(s => s.winner === 'a').length}
                </div>
                <div class="match-card-actions">
                  <button class="btn btn-sm open-match-btn" data-id="${m.id}">Open</button>
                  <button class="btn btn-sm btn-danger delete-match-btn" data-id="${m.id}">Delete</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;

    document.getElementById('new-match-btn').addEventListener('click', () => createNewMatch());

    container.querySelectorAll('.open-match-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await loadMatch(btn.dataset.id);
      });
    });

    container.querySelectorAll('.delete-match-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (confirm('Delete this match? This cannot be undone.')) {
          await apiCall('delete_match', btn.dataset.id);
          showToast('Match deleted', 'info');
          renderHomeScreen(container);
        }
      });
    });

    container.querySelectorAll('.match-card').forEach(card => {
      card.addEventListener('click', async () => await loadMatch(card.dataset.id));
    });
  }

  function createNewMatch() {
    state.currentMatch = {
      id: null,
      date: new Date().toISOString(),
      location: '',
      homeTeam: {
        name: 'Home Team',
        coach: '',
        players: [
          { number: 1, name: '', position: '' },
          { number: 2, name: '', position: '' },
          { number: 3, name: '', position: '' },
          { number: 4, name: '', position: '' },
          { number: 5, name: '', position: '' },
          { number: 6, name: '', position: '' },
        ],
        startingLineup: [null, null, null, null, null, null],
      },
      awayTeam: {
        name: 'Away Team',
        coach: '',
        players: [
          { number: 1, name: '', position: '' },
          { number: 2, name: '', position: '' },
          { number: 3, name: '', position: '' },
          { number: 4, name: '', position: '' },
          { number: 5, name: '', position: '' },
          { number: 6, name: '', position: '' },
        ],
        startingLineup: [null, null, null, null, null, null],
      },
      bestOf: 5,
      sets: [],
      rallies: [],
      codeSettings: JSON.parse(JSON.stringify(state.codeSettings)),
    };
    state.currentSet = 1;
    state.currentRally = null;
    state.servingTeam = '*';
    state.homeRotation = 1;
    state.awayRotation = 1;
    navigateTo('setup');
  }

  async function loadMatch(id) {
    const result = await apiCall('load_match', id);
    if (result.success) {
      state.currentMatch = result.match;
      const sets = state.currentMatch.sets || [];
      state.currentSet = sets.length > 0 ? sets.length : 1;
      if (state.currentMatch.codeSettings) {
        state.codeSettings = state.currentMatch.codeSettings;
        parser.updateSettings(state.codeSettings);
      }
      // Ensure startingLineup exists on older matches
      if (!state.currentMatch.homeTeam.startingLineup) state.currentMatch.homeTeam.startingLineup = [null, null, null, null, null, null];
      if (!state.currentMatch.awayTeam.startingLineup) state.currentMatch.awayTeam.startingLineup = [null, null, null, null, null, null];

      // Restore rotation from last rally in current set
      restoreRotationState();
      navigateTo('coding');
    } else {
      showToast('Failed to load match: ' + result.error, 'error');
    }
  }

  function restoreRotationState() {
    const match = state.currentMatch;
    if (!match || !match.rallies) {
      state.homeRotation = 1;
      state.awayRotation = 1;
      return;
    }
    const currentSetRallies = match.rallies.filter(r => r.setNumber === state.currentSet);
    if (currentSetRallies.length > 0) {
      const last = currentSetRallies[currentSetRallies.length - 1];
      state.homeRotation = last.homeRotation || 1;
      state.awayRotation = last.awayRotation || 1;
      state.servingTeam = last.servingTeam || '*';
    } else {
      state.homeRotation = 1;
      state.awayRotation = 1;
    }
  }

  async function saveCurrentMatch() {
    if (!state.currentMatch) return;
    state.currentMatch.codeSettings = state.codeSettings;
    const result = await apiCall('save_match', JSON.stringify(state.currentMatch));
    if (result.success) {
      state.currentMatch.id = result.id;
    }
    return result;
  }

  // ==================== ROTATION HELPERS ====================
  /**
   * Get the player number in a given zone based on lineup and rotation.
   * lineup: array of 6 player numbers in service order (index 0 = position 1 = server)
   * rotation: 1-6 (1 = starting, 2 = rotated once, etc.)
   * zone: 1-6 (volleyball court zones)
   *
   * Volleyball zone-to-service-order mapping:
   * Zone 1 = Position 1 (server), Zone 6 = Position 2, Zone 5 = Position 3,
   * Zone 4 = Position 4, Zone 3 = Position 5, Zone 2 = Position 6
   */
  function getPlayerInZone(lineup, rotation, zone) {
    if (!lineup || lineup.length < 6) return null;
    const zoneToPos = { 1: 0, 6: 1, 5: 2, 4: 3, 3: 4, 2: 5 };
    const posIndex = zoneToPos[zone];
    if (posIndex === undefined) return null;
    const rotatedIndex = (posIndex + (rotation - 1)) % 6;
    return lineup[rotatedIndex] || null;
  }

  function updateCourtDiagram() {
    const match = state.currentMatch;
    if (!match) return;

    const homeLineup = match.homeTeam.startingLineup || [];
    const awayLineup = match.awayTeam.startingLineup || [];

    for (let zone = 1; zone <= 6; zone++) {
      const homePlayer = getPlayerInZone(homeLineup, state.homeRotation, zone);
      const awayPlayer = getPlayerInZone(awayLineup, state.awayRotation, zone);

      const homeEl = document.getElementById(`home-z${zone}`);
      const awayEl = document.getElementById(`away-z${zone}`);

      if (homeEl) {
        if (homePlayer) {
          const p = match.homeTeam.players.find(pl => pl.number === homePlayer);
          homeEl.textContent = p ? `#${p.number} ${p.name || ''}`.trim() : `#${homePlayer}`;
        } else {
          homeEl.textContent = '';
        }
      }
      if (awayEl) {
        if (awayPlayer) {
          const p = match.awayTeam.players.find(pl => pl.number === awayPlayer);
          awayEl.textContent = p ? `#${p.number} ${p.name || ''}`.trim() : `#${awayPlayer}`;
        } else {
          awayEl.textContent = '';
        }
      }
    }
  }

  // ==================== MATCH SETUP SCREEN ====================
  function renderSetupScreen(container) {
    const match = state.currentMatch;
    if (!match) { navigateTo('home'); return; }

    container.innerHTML = `
      <div class="setup-container">
        <h2 style="margin-bottom: 20px;">Match Setup</h2>
        <div class="setup-options">
          <div class="form-row">
            <div class="form-group">
              <label>Match Date</label>
              <input type="date" class="form-control" id="match-date" value="${match.date ? match.date.split('T')[0] : ''}">
            </div>
            <div class="form-group">
              <label>Location</label>
              <input type="text" class="form-control" id="match-location" value="${esc(match.location || '')}" placeholder="Venue name">
            </div>
            <div class="form-group">
              <label>Best Of</label>
              <select class="form-control" id="match-bestof">
                <option value="3" ${match.bestOf === 3 ? 'selected' : ''}>Best of 3</option>
                <option value="5" ${match.bestOf === 5 ? 'selected' : ''}>Best of 5</option>
              </select>
            </div>
          </div>
        </div>

        <div class="setup-teams">
          ${renderTeamSetup('home', match.homeTeam)}
          ${renderTeamSetup('away', match.awayTeam)}
        </div>

        <div class="setup-actions">
          <button class="btn" id="cancel-setup-btn">Cancel</button>
          <button class="btn btn-primary" id="start-match-btn">Start Coding</button>
        </div>
      </div>
    `;

    // Event listeners
    document.getElementById('match-date').addEventListener('change', (e) => { match.date = e.target.value; });
    document.getElementById('match-location').addEventListener('change', (e) => { match.location = e.target.value; });
    document.getElementById('match-bestof').addEventListener('change', (e) => { match.bestOf = parseInt(e.target.value); });

    container.querySelectorAll('.team-name-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const team = e.target.dataset.team === 'home' ? match.homeTeam : match.awayTeam;
        team.name = e.target.value;
      });
    });

    container.querySelectorAll('.player-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const team = e.target.dataset.team === 'home' ? match.homeTeam : match.awayTeam;
        const idx = parseInt(e.target.dataset.index);
        const field = e.target.dataset.field;
        if (!team.players[idx]) return;
        if (field === 'number') {
          team.players[idx].number = parseInt(e.target.value) || 0;
        } else {
          team.players[idx][field] = e.target.value;
        }
      });
    });

    container.querySelectorAll('.add-player-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const team = btn.dataset.team === 'home' ? match.homeTeam : match.awayTeam;
        const maxNum = Math.max(...team.players.map(p => p.number), 0);
        team.players.push({ number: maxNum + 1, name: '', position: '' });
        renderSetupScreen(container);
      });
    });

    container.querySelectorAll('.remove-player-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const team = btn.dataset.team === 'home' ? match.homeTeam : match.awayTeam;
        const idx = parseInt(btn.dataset.index);
        if (team.players.length > 1) {
          team.players.splice(idx, 1);
          renderSetupScreen(container);
        }
      });
    });

    // Lineup selects
    container.querySelectorAll('.lineup-select').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const team = e.target.dataset.team === 'home' ? match.homeTeam : match.awayTeam;
        const pos = parseInt(e.target.dataset.pos);
        team.startingLineup[pos] = e.target.value ? parseInt(e.target.value) : null;
      });
    });

    document.getElementById('cancel-setup-btn').addEventListener('click', () => navigateTo('home'));

    document.getElementById('start-match-btn').addEventListener('click', async () => {
      if (!match.homeTeam.name.trim() || !match.awayTeam.name.trim()) {
        showToast('Please enter team names', 'error');
        return;
      }
      if (!match.rallies) match.rallies = [];
      if (!match.sets) match.sets = [];
      state.currentSet = 1;
      state.servingTeam = '*';
      state.homeRotation = 1;
      state.awayRotation = 1;
      state.currentRally = null;
      await saveCurrentMatch();
      showToast('Match saved', 'success');
      navigateTo('coding');
    });
  }

  function renderTeamSetup(side, team) {
    const positions = ['OH', 'MB', 'S', 'OPP', 'L', 'OH2', 'MB2', ''];
    const lineup = team.startingLineup || [null, null, null, null, null, null];
    const posLabels = ['Pos 1 (Serve)', 'Pos 2', 'Pos 3', 'Pos 4', 'Pos 5', 'Pos 6'];

    return `
      <div class="team-panel ${side}">
        <h3>${side === 'home' ? 'Home Team' : 'Away Team'}</h3>
        <div class="form-group">
          <label>Team Name</label>
          <input type="text" class="form-control team-name-input" data-team="${side}" value="${esc(team.name)}">
        </div>
        <table class="roster-table">
          <thead>
            <tr>
              <th style="width:60px">#</th>
              <th>Name</th>
              <th style="width:100px">Position</th>
              <th style="width:40px"></th>
            </tr>
          </thead>
          <tbody>
            ${team.players.map((p, i) => `
              <tr>
                <td><input type="number" class="num-input player-input" data-team="${side}" data-index="${i}" data-field="number" value="${p.number}" min="0" max="99"></td>
                <td><input type="text" class="player-input" data-team="${side}" data-index="${i}" data-field="name" value="${esc(p.name)}" placeholder="Player name"></td>
                <td>
                  <select class="form-control player-input pos-select" data-team="${side}" data-index="${i}" data-field="position">
                    ${positions.map(pos => `<option value="${pos}" ${p.position === pos ? 'selected' : ''}>${pos || '\u2014'}</option>`).join('')}
                  </select>
                </td>
                <td><button class="btn-icon remove-player-btn" data-team="${side}" data-index="${i}" title="Remove">\u2715</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <button class="btn btn-sm add-player-btn" data-team="${side}">+ Add Player</button>

        <h4 style="margin-top: 16px; font-size: 14px;">Starting Lineup (Service Order)</h4>
        <p style="font-size: 11px; color: var(--text-muted); margin-bottom: 8px;">Position 1 serves first. Players rotate 1\u21922\u21923\u21924\u21925\u21926\u21921.</p>
        <div class="lineup-grid">
          ${posLabels.map((label, i) => `
            <div class="lineup-slot">
              <label>${label}</label>
              <select class="lineup-select" data-team="${side}" data-pos="${i}">
                <option value="">-- Select --</option>
                ${team.players.map(p => `<option value="${p.number}" ${lineup[i] === p.number ? 'selected' : ''}>#${p.number} ${esc(p.name)}</option>`).join('')}
              </select>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // ==================== LIVE CODING SCREEN ====================
  function renderCodingScreen(container) {
    const match = state.currentMatch;
    if (!match) { navigateTo('home'); return; }

    const homeScore = getCurrentScore('*');
    const awayScore = getCurrentScore('a');
    const setScores = getSetScores();

    container.innerHTML = `
      <div class="coding-container">
        <!-- Scoreboard -->
        <div class="scoreboard">
          <div class="scoreboard-team">
            <span class="serving-indicator ${state.servingTeam === '*' ? 'active' : ''}" id="home-serving"></span>
            <span class="scoreboard-team-name" style="color: var(--home-color)">${esc(match.homeTeam.name)}</span>
            <span class="rotation-badge" id="home-rotation">R${state.homeRotation}</span>
          </div>
          <span class="scoreboard-score score-home" id="home-score">${homeScore}</span>
          <div class="scoreboard-set">
            <span class="scoreboard-set-label">Set ${state.currentSet}</span>
            <div class="scoreboard-set-scores" id="set-scores">
              ${setScores.map(s => `<span>${s.homeScore}-${s.awayScore}</span>`).join(' ')}
            </div>
          </div>
          <span class="scoreboard-score score-away" id="away-score">${awayScore}</span>
          <div class="scoreboard-team">
            <span class="rotation-badge" id="away-rotation">R${state.awayRotation}</span>
            <span class="scoreboard-team-name" style="color: var(--away-color)">${esc(match.awayTeam.name)}</span>
            <span class="serving-indicator ${state.servingTeam === 'a' ? 'active' : ''}" id="away-serving"></span>
          </div>
        </div>

        <!-- Left panel: Code list -->
        <div class="code-list-panel">
          <div class="code-list-header">
            <span>Code List</span>
            <span id="code-count">${(match.rallies || []).reduce((n, r) => n + (r.actions || []).length, 0)} codes</span>
          </div>
          <div class="code-list" id="code-list">
            ${renderCodeList()}
          </div>
        </div>

        <!-- Center panel -->
        <div class="center-panel">
          <!-- Code input -->
          <div class="code-input-container">
            <div class="code-input-row">
              <input type="text" id="code-input" placeholder="e.g. *19AV4# or *01SQ16.05= (compound)" autocomplete="off" spellcheck="false">
              <button class="btn" id="submit-code-btn">Enter</button>
              <button class="btn" id="undo-btn" title="Undo last code">Undo</button>
            </div>
            <div class="code-preview" id="code-preview"></div>
          </div>

          <!-- Court diagram -->
          <div class="court-container">
            <div class="court" id="court-diagram">
              <div class="court-team-label" style="color: var(--away-color)">${esc(match.awayTeam.name)}</div>
              <div class="court-half away-half" id="court-away">
                <div class="court-zone" data-zone="4"><span class="zone-label">4</span><span class="zone-player" id="away-z4"></span></div>
                <div class="court-zone" data-zone="3"><span class="zone-label">3</span><span class="zone-player" id="away-z3"></span></div>
                <div class="court-zone" data-zone="2"><span class="zone-label">2</span><span class="zone-player" id="away-z2"></span></div>
                <div class="court-zone" data-zone="5"><span class="zone-label">5</span><span class="zone-player" id="away-z5"></span></div>
                <div class="court-zone" data-zone="6"><span class="zone-label">6</span><span class="zone-player" id="away-z6"></span></div>
                <div class="court-zone" data-zone="1"><span class="zone-label">1</span><span class="zone-player" id="away-z1"></span></div>
              </div>
              <div class="court-net-divider"></div>
              <div class="court-half home-half" id="court-home">
                <div class="court-zone" data-zone="4"><span class="zone-label">4</span><span class="zone-player" id="home-z4"></span></div>
                <div class="court-zone" data-zone="3"><span class="zone-label">3</span><span class="zone-player" id="home-z3"></span></div>
                <div class="court-zone" data-zone="2"><span class="zone-label">2</span><span class="zone-player" id="home-z2"></span></div>
                <div class="court-zone" data-zone="5"><span class="zone-label">5</span><span class="zone-player" id="home-z5"></span></div>
                <div class="court-zone" data-zone="6"><span class="zone-label">6</span><span class="zone-player" id="home-z6"></span></div>
                <div class="court-zone" data-zone="1"><span class="zone-label">1</span><span class="zone-player" id="home-z1"></span></div>
              </div>
              <div class="court-team-label" style="color: var(--home-color)">${esc(match.homeTeam.name)}</div>
            </div>
          </div>

          <!-- Action bar -->
          <div class="action-bar">
            <button class="btn btn-sm" id="new-rally-btn">New Rally</button>
            <button class="btn btn-sm" id="point-home-btn" style="color:var(--home-color)">Point ${esc(match.homeTeam.name)}</button>
            <button class="btn btn-sm" id="point-away-btn" style="color:var(--away-color)">Point ${esc(match.awayTeam.name)}</button>
            <button class="btn btn-sm" id="end-set-btn">End Set</button>
            <button class="btn btn-sm" id="toggle-serve-btn">Switch Serve</button>
          </div>

          <!-- Quick reference -->
          <div class="help-panel">
            <h4>Quick Reference</h4>
            <div class="help-grid">
              <span class="help-code">*</span><span>Home team</span>
              <span class="help-code">a</span><span>Away team</span>
              <span class="help-code">S R A B D E F</span><span>Serve Recep Atk Blk Dig Set Free</span>
              <span class="help-code"># + ! - / =</span><span>Kill Pos OK Neg Poor Error</span>
            </div>
          </div>
        </div>

        <!-- Right panel: Player buttons -->
        <div class="player-panel home">
          <div class="player-panel-header">${esc(match.homeTeam.name)}</div>
          <div class="player-buttons">
            ${match.homeTeam.players.map(p => `
              <button class="player-btn" data-team="*" data-number="${p.number}">
                <span class="player-num">#${p.number}</span>
                <span class="player-name">${esc(p.name || 'Player ' + p.number)}</span>
                <span class="player-pos">${p.position || ''}</span>
              </button>
            `).join('')}
            <div style="border-top: 1px solid var(--border); margin: 8px 0; padding-top: 8px;">
              <div class="player-panel-header" style="color: var(--away-color); padding: 4px;">${esc(match.awayTeam.name)}</div>
            </div>
            ${match.awayTeam.players.map(p => `
              <button class="player-btn" data-team="a" data-number="${p.number}">
                <span class="player-num">#${p.number}</span>
                <span class="player-name">${esc(p.name || 'Player ' + p.number)}</span>
                <span class="player-pos">${p.position || ''}</span>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    // Event listeners
    const codeInput = document.getElementById('code-input');
    codeInput.addEventListener('input', () => previewCode(codeInput));
    codeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitCode(codeInput);
    });
    codeInput.focus();

    document.getElementById('submit-code-btn').addEventListener('click', () => submitCode(codeInput));
    document.getElementById('undo-btn').addEventListener('click', () => undoLastCode());
    document.getElementById('new-rally-btn').addEventListener('click', () => startNewRally());
    document.getElementById('point-home-btn').addEventListener('click', () => awardPoint('*'));
    document.getElementById('point-away-btn').addEventListener('click', () => awardPoint('a'));
    document.getElementById('end-set-btn').addEventListener('click', () => endCurrentSet());
    document.getElementById('toggle-serve-btn').addEventListener('click', () => {
      state.servingTeam = state.servingTeam === '*' ? 'a' : '*';
      updateScoreboard();
    });

    container.querySelectorAll('.player-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const team = btn.dataset.team;
        const num = String(btn.dataset.number).padStart(2, '0');
        codeInput.value = team + num;
        codeInput.focus();
        previewCode(codeInput);
      });
    });

    container.querySelectorAll('.code-entry[data-index]').forEach(entry => {
      entry.addEventListener('click', () => {
        const idx = parseInt(entry.dataset.index);
        state.selectedCodeIndex = idx;
        container.querySelectorAll('.code-entry').forEach(e => e.classList.remove('selected'));
        entry.classList.add('selected');
      });
    });

    container.querySelectorAll('.court-zone').forEach(zone => {
      zone.addEventListener('click', () => {
        const zoneNum = zone.dataset.zone;
        const input = document.getElementById('code-input');
        input.value += zoneNum;
        input.focus();
        previewCode(input);
      });
    });

    // Populate court with current rotation
    updateCourtDiagram();
  }

  function previewCode(input) {
    const preview = document.getElementById('code-preview');
    const raw = input.value.trim();
    if (!raw) {
      preview.textContent = 'Format: [*|a][##][skill][type][eval][zones]  |  Compound: code.player##eval';
      preview.className = 'code-preview';
      input.className = '';
      input.id = 'code-input';
      return;
    }
    // Check for compound code (contains a dot)
    if (raw.includes('.')) {
      const result = parser.parseCompound(raw);
      if (result.compound && result.primary.valid && result.secondary.valid) {
        preview.textContent = parser.describeCompound(result.primary, result.secondary);
        preview.className = 'code-preview';
        input.className = 'valid';
      } else if (result.compound) {
        const err = !result.primary.valid ? result.primary.error : result.secondary.error;
        preview.textContent = err || 'Invalid compound code';
        preview.className = 'code-preview error';
        input.className = 'invalid';
      } else {
        const action = result.action;
        if (action.valid) {
          preview.textContent = parser.describe(action);
          preview.className = 'code-preview';
          input.className = 'valid';
        } else {
          preview.textContent = action.error;
          preview.className = 'code-preview error';
          input.className = 'invalid';
        }
      }
    } else {
      const action = parser.parse(raw);
      if (action.valid) {
        preview.textContent = parser.describe(action);
        preview.className = 'code-preview';
        input.className = 'valid';
      } else {
        preview.textContent = action.error;
        preview.className = 'code-preview error';
        input.className = 'invalid';
      }
    }
    input.id = 'code-input';
  }

  function submitCode(input) {
    const raw = input.value.trim();
    if (!raw) return;

    // Check for compound code
    if (raw.includes('.')) {
      const result = parser.parseCompound(raw);
      if (!result.compound) {
        if (!result.action.valid) {
          showToast(result.action.error, 'error');
          return;
        }
      } else {
        if (!result.primary.valid) {
          showToast(result.primary.error, 'error');
          return;
        }
        if (!result.secondary.valid) {
          showToast(result.secondary.error || 'Invalid compound secondary', 'error');
          return;
        }

        // Validate both against rosters
        const v1 = parser.validateAgainstRosters(result.primary, state.currentMatch.homeTeam, state.currentMatch.awayTeam);
        if (v1.warning) showToast(v1.warning, 'info');
        const v2 = parser.validateAgainstRosters(result.secondary, state.currentMatch.homeTeam, state.currentMatch.awayTeam);
        if (v2.warning) showToast(v2.warning, 'info');

        if (!state.currentRally) startNewRally();

        const ts = new Date().toISOString();

        // Add primary action
        state.currentRally.actions.push({
          code: result.primary.raw,
          team: result.primary.team,
          playerNumber: result.primary.playerNumber,
          skill: result.primary.skill,
          type: result.primary.type,
          evaluation: result.primary.evaluation,
          startZone: result.primary.startZone,
          endZone: result.primary.endZone,
          timestamp: ts,
          compound: true,
        });

        // Add secondary action
        state.currentRally.actions.push({
          code: result.secondary.raw,
          team: result.secondary.team,
          playerNumber: result.secondary.playerNumber,
          skill: result.secondary.skill,
          type: result.secondary.type,
          evaluation: result.secondary.evaluation,
          startZone: result.secondary.startZone,
          endZone: result.secondary.endZone,
          timestamp: ts,
          compound: true,
        });

        // Auto-detect points from primary action
        if (parser.isPointForTeam(result.primary)) {
          awardPoint(result.primary.team);
        } else if (parser.isErrorPoint(result.primary)) {
          awardPoint(result.primary.team === '*' ? 'a' : '*');
        }
        // Also check secondary (e.g. block kill, reception error)
        else if (parser.isPointForTeam(result.secondary)) {
          awardPoint(result.secondary.team);
        } else if (parser.isErrorPoint(result.secondary)) {
          awardPoint(result.secondary.team === '*' ? 'a' : '*');
        }

        input.value = '';
        previewCode(input);
        saveCurrentMatch();
        updateCodeList();
        updateScoreboard();
        input.focus();
        return;
      }
    }

    // Standard single code
    const action = parser.parse(raw);
    if (!action.valid) {
      showToast(action.error, 'error');
      return;
    }

    const validated = parser.validateAgainstRosters(action, state.currentMatch.homeTeam, state.currentMatch.awayTeam);
    if (validated.warning) showToast(validated.warning, 'info');

    if (!state.currentRally) startNewRally();

    state.currentRally.actions.push({
      code: raw,
      team: action.team,
      playerNumber: action.playerNumber,
      skill: action.skill,
      type: action.type,
      evaluation: action.evaluation,
      startZone: action.startZone,
      endZone: action.endZone,
      timestamp: new Date().toISOString(),
    });

    // Auto-detect points
    if (parser.isPointForTeam(action)) {
      awardPoint(action.team);
    } else if (parser.isErrorPoint(action)) {
      awardPoint(action.team === '*' ? 'a' : '*');
    }

    input.value = '';
    previewCode(input);
    saveCurrentMatch();
    updateCodeList();
    updateCourtHighlight(action);
    updateScoreboard();
    input.focus();
  }

  function startNewRally() {
    const match = state.currentMatch;
    if (!match.rallies) match.rallies = [];

    state.currentRally = {
      id: match.rallies.length + 1,
      setNumber: state.currentSet,
      homeScore: getCurrentScore('*'),
      awayScore: getCurrentScore('a'),
      servingTeam: state.servingTeam,
      homeRotation: state.homeRotation,
      awayRotation: state.awayRotation,
      actions: [],
      pointWonBy: null,
    };
    match.rallies.push(state.currentRally);
    updateCodeList();
  }

  function awardPoint(team) {
    if (state.currentRally) {
      state.currentRally.pointWonBy = team;
    }

    // Sideout: receiving team wins the point and gains serve
    if (team !== state.servingTeam) {
      state.servingTeam = team;
      // The team that just won serve rotates
      if (team === '*') {
        state.homeRotation = (state.homeRotation % 6) + 1;
      } else {
        state.awayRotation = (state.awayRotation % 6) + 1;
      }
    }

    startNewRally();
    updateScoreboard();
    updateCourtDiagram();
    saveCurrentMatch();
  }

  function endCurrentSet() {
    const homeScore = getCurrentScore('*');
    const awayScore = getCurrentScore('a');
    const winner = homeScore > awayScore ? '*' : 'a';
    const match = state.currentMatch;
    if (!match.sets) match.sets = [];

    match.sets.push({ setNumber: state.currentSet, homeScore, awayScore, winner });

    state.currentSet++;
    state.currentRally = null;
    state.servingTeam = state.servingTeam === '*' ? 'a' : '*';
    state.homeRotation = 1;
    state.awayRotation = 1;

    showToast(`Set ${state.currentSet - 1} ended: ${homeScore}-${awayScore}`, 'info');
    saveCurrentMatch();
    updateScoreboard();
    updateCodeList();
    updateCourtDiagram();
  }

  function undoLastCode() {
    const match = state.currentMatch;
    if (!match.rallies || match.rallies.length === 0) return;

    for (let i = match.rallies.length - 1; i >= 0; i--) {
      const rally = match.rallies[i];
      if (rally.actions && rally.actions.length > 0) {
        const removed = rally.actions.pop();

        if (rally.actions.length === 0 && rally.pointWonBy) {
          rally.pointWonBy = null;
        }

        if (rally.actions.length === 0 && i === match.rallies.length - 1) {
          if (match.rallies.length > 1) {
            match.rallies.pop();
            state.currentRally = match.rallies[match.rallies.length - 1];
          }
        }

        // Restore rotation from last remaining rally
        restoreRotationState();

        showToast(`Undone: ${removed.code}`, 'info');
        updateCodeList();
        updateScoreboard();
        updateCourtDiagram();
        saveCurrentMatch();
        return;
      }
    }
    showToast('Nothing to undo', 'info');
  }

  function getCurrentScore(team) {
    const match = state.currentMatch;
    if (!match || !match.rallies) return 0;
    let score = 0;
    for (const rally of match.rallies) {
      if (rally.setNumber === state.currentSet && rally.pointWonBy === team) score++;
    }
    return score;
  }

  function getSetScores() {
    const match = state.currentMatch;
    return (match && match.sets) ? match.sets : [];
  }

  function updateScoreboard() {
    const homeScoreEl = document.getElementById('home-score');
    const awayScoreEl = document.getElementById('away-score');
    const homeServing = document.getElementById('home-serving');
    const awayServing = document.getElementById('away-serving');
    const setScoresEl = document.getElementById('set-scores');

    if (homeScoreEl) homeScoreEl.textContent = getCurrentScore('*');
    if (awayScoreEl) awayScoreEl.textContent = getCurrentScore('a');
    if (homeServing) homeServing.className = `serving-indicator ${state.servingTeam === '*' ? 'active' : ''}`;
    if (awayServing) awayServing.className = `serving-indicator ${state.servingTeam === 'a' ? 'active' : ''}`;

    if (setScoresEl) {
      const setScores = getSetScores();
      setScoresEl.innerHTML = setScores.map(s => `<span>${s.homeScore}-${s.awayScore}</span>`).join(' ');
    }

    const setLabel = document.querySelector('.scoreboard-set-label');
    if (setLabel) setLabel.textContent = `Set ${state.currentSet}`;

    const codeCount = document.getElementById('code-count');
    if (codeCount) {
      const total = (state.currentMatch.rallies || []).reduce((n, r) => n + (r.actions || []).length, 0);
      codeCount.textContent = `${total} codes`;
    }

    // Rotation badges
    const homeRot = document.getElementById('home-rotation');
    const awayRot = document.getElementById('away-rotation');
    if (homeRot) homeRot.textContent = `R${state.homeRotation}`;
    if (awayRot) awayRot.textContent = `R${state.awayRotation}`;
  }

  function renderCodeList() {
    const match = state.currentMatch;
    if (!match || !match.rallies) return '<div class="empty-state" style="padding:20px">No codes entered yet</div>';

    let html = '';
    let lastSet = 0;

    for (const rally of match.rallies) {
      if (rally.setNumber !== lastSet) {
        html += `<div class="code-entry rally-separator">Set ${rally.setNumber}</div>`;
        lastSet = rally.setNumber;
      }

      if (rally.actions.length > 0 || rally.pointWonBy) {
        const rallyScore = `${rally.homeScore || 0}-${rally.awayScore || 0}`;
        const rotInfo = `R${rally.homeRotation || '?'}/${rally.awayRotation || '?'}`;
        html += `<div class="code-entry rally-separator">${rally.pointWonBy ? `Rally #${rally.id} (${rallyScore}) ${rotInfo}` : `Rally #${rally.id}`}</div>`;
      }

      for (let i = 0; i < (rally.actions || []).length; i++) {
        const action = rally.actions[i];
        const parsed = parser.parse(action.code);
        const teamClass = action.team === '*' ? 'home' : 'away';
        const isError = action.evaluation === '=' ? ' error-entry' : '';
        html += `<div class="code-entry ${teamClass}${isError}" data-rally="${rally.id}" data-index="${i}">
          <span class="code-entry-raw">${esc(action.code)}</span>
          <span class="code-entry-desc">${esc(parser.describe(parsed))}</span>
        </div>`;
      }
    }

    return html || '<div class="empty-state" style="padding:20px">No codes entered yet</div>';
  }

  function updateCodeList() {
    const codeList = document.getElementById('code-list');
    if (codeList) {
      codeList.innerHTML = renderCodeList();
      codeList.scrollTop = codeList.scrollHeight;
    }
  }

  function updateCourtHighlight(action) {
    document.querySelectorAll('.court-zone').forEach(z => {
      z.classList.remove('highlighted', 'start-zone', 'end-zone');
    });

    if (action && action.startZone) {
      const courtHalf = action.team === '*' ? 'court-home' : 'court-away';
      const zones = document.getElementById(courtHalf)?.querySelectorAll('.court-zone');
      zones?.forEach(z => {
        if (z.dataset.zone == action.startZone) z.classList.add('start-zone');
      });
    }
    if (action && action.endZone) {
      const otherHalf = action.team === '*' ? 'court-away' : 'court-home';
      const zones = document.getElementById(otherHalf)?.querySelectorAll('.court-zone');
      zones?.forEach(z => {
        if (z.dataset.zone == action.endZone) z.classList.add('end-zone');
      });
    }
  }

  // ==================== STATISTICS SCREEN ====================
  function renderStatsScreen(container) {
    const match = state.currentMatch;
    if (!match) { navigateTo('home'); return; }

    const stats = calculator.calculateMatchStats(match);

    container.innerHTML = `
      <div class="stats-container">
        <div class="stats-header">
          <h2>Match Statistics</h2>
          <div class="stats-filters">
            <label>Set:</label>
            <select id="stats-set-filter">
              <option value="">All Sets</option>
              ${Array.from({ length: state.currentSet }, (_, i) => `<option value="${i + 1}">Set ${i + 1}</option>`).join('')}
            </select>
            <label>Rotation:</label>
            <select id="stats-rotation-filter">
              <option value="">All</option>
              <option value="1">R1</option>
              <option value="2">R2</option>
              <option value="3">R3</option>
              <option value="4">R4</option>
              <option value="5">R5</option>
              <option value="6">R6</option>
            </select>
            <button class="btn btn-sm" id="export-stats-btn">Export CSV</button>
            <button class="btn btn-sm" id="copy-stats-btn">Copy Summary</button>
          </div>
        </div>

        <div class="stats-tabs">
          <button class="stats-tab active" data-tab="summary">Team Summary</button>
          <button class="stats-tab" data-tab="attack">Attack</button>
          <button class="stats-tab" data-tab="serve">Serve</button>
          <button class="stats-tab" data-tab="reception">Reception</button>
          <button class="stats-tab" data-tab="block">Block & Dig</button>
          <button class="stats-tab" data-tab="rotation">By Rotation</button>
          <button class="stats-tab" data-tab="flow">Match Flow</button>
        </div>

        <div id="stats-content">
          ${renderStatsSummary(stats)}
        </div>
      </div>
    `;

    function getFilters() {
      const setFilter = document.getElementById('stats-set-filter').value;
      const rotFilter = document.getElementById('stats-rotation-filter').value;
      const filters = {};
      if (setFilter) filters.setNumber = parseInt(setFilter);
      if (rotFilter) {
        filters.homeRotation = parseInt(rotFilter);
        filters.awayRotation = parseInt(rotFilter);
      }
      return filters;
    }

    container.querySelectorAll('.stats-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        container.querySelectorAll('.stats-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const content = document.getElementById('stats-content');
        const filters = getFilters();
        const filteredStats = calculator.calculateMatchStats(match, filters);
        switch (tab.dataset.tab) {
          case 'summary': content.innerHTML = renderStatsSummary(filteredStats); break;
          case 'attack': content.innerHTML = renderAttackStats(filteredStats, match, filters); break;
          case 'serve': content.innerHTML = renderServeStats(filteredStats, match, filters); break;
          case 'reception': content.innerHTML = renderReceptionStats(filteredStats); break;
          case 'block': content.innerHTML = renderBlockDigStats(filteredStats); break;
          case 'rotation': content.innerHTML = renderRotationStats(match, filters); break;
          case 'flow': content.innerHTML = renderMatchFlow(match, filters); break;
        }
      });
    });

    document.getElementById('stats-set-filter').addEventListener('change', () => {
      const activeTab = container.querySelector('.stats-tab.active');
      if (activeTab) activeTab.click();
    });
    document.getElementById('stats-rotation-filter').addEventListener('change', () => {
      const activeTab = container.querySelector('.stats-tab.active');
      if (activeTab) activeTab.click();
    });

    document.getElementById('export-stats-btn').addEventListener('click', () => {
      const csv = calculator.toCSV(stats);
      downloadText(csv, `${match.homeTeam.name}_vs_${match.awayTeam.name}_stats.csv`, 'text/csv');
      showToast('CSV downloaded', 'success');
    });

    document.getElementById('copy-stats-btn').addEventListener('click', () => {
      const text = calculator.generateSummaryText(stats);
      navigator.clipboard.writeText(text).then(() => showToast('Copied to clipboard', 'success'));
    });
  }

  function renderStatsSummary(stats) {
    return `
      <div class="team-comparison">
        ${renderTeamSummaryCard(stats.home, 'home')}
        ${renderTeamSummaryCard(stats.away, 'away')}
      </div>
    `;
  }

  function renderTeamSummaryCard(teamStats, side) {
    const atk = teamStats.attack;
    const srv = teamStats.serve;
    const rec = teamStats.reception;
    const blk = teamStats.block;
    const dig = teamStats.dig;

    return `
      <div class="team-stats-card ${side}">
        <h3>${esc(teamStats.teamName)}</h3>

        <h4 style="margin-top:12px; font-size:13px; color:var(--text-muted);">ATTACK</h4>
        <div class="stat-row"><span class="stat-label">Total Attacks</span><span class="stat-value">${atk.total}</span></div>
        <div class="stat-row"><span class="stat-label">Kills</span><span class="stat-value good">${atk.kills}</span></div>
        <div class="stat-row"><span class="stat-label">Errors</span><span class="stat-value bad">${atk.errors}</span></div>
        <div class="stat-row"><span class="stat-label">Kill %</span><span class="stat-value">${atk.killPct}%</span></div>
        <div class="stat-row"><span class="stat-label">Efficiency</span><span class="stat-value">${atk.efficiency}%</span></div>

        <h4 style="margin-top:12px; font-size:13px; color:var(--text-muted);">SERVE</h4>
        <div class="stat-row"><span class="stat-label">Total Serves</span><span class="stat-value">${srv.total}</span></div>
        <div class="stat-row"><span class="stat-label">Aces</span><span class="stat-value good">${srv.aces}</span></div>
        <div class="stat-row"><span class="stat-label">Errors</span><span class="stat-value bad">${srv.errors}</span></div>
        <div class="stat-row"><span class="stat-label">Ace %</span><span class="stat-value">${srv.acePct}%</span></div>

        <h4 style="margin-top:12px; font-size:13px; color:var(--text-muted);">RECEPTION</h4>
        <div class="stat-row"><span class="stat-label">Total</span><span class="stat-value">${rec.total}</span></div>
        <div class="stat-row"><span class="stat-label">Perfect (#)</span><span class="stat-value good">${rec.perfect}</span></div>
        <div class="stat-row"><span class="stat-label">Positive (+)</span><span class="stat-value">${rec.positive}</span></div>
        <div class="stat-row"><span class="stat-label">Errors</span><span class="stat-value bad">${rec.errors}</span></div>
        <div class="stat-row"><span class="stat-label">Pass Rating</span><span class="stat-value">${rec.passRating}</span></div>

        <h4 style="margin-top:12px; font-size:13px; color:var(--text-muted);">BLOCK</h4>
        <div class="stat-row"><span class="stat-label">Kill Blocks</span><span class="stat-value good">${blk.soloBlocks}</span></div>
        <div class="stat-row"><span class="stat-label">Errors</span><span class="stat-value bad">${blk.blockErrors}</span></div>
        <div class="stat-row"><span class="stat-label">Touches</span><span class="stat-value">${blk.touches}</span></div>

        <h4 style="margin-top:12px; font-size:13px; color:var(--text-muted);">DIG</h4>
        <div class="stat-row"><span class="stat-label">Total</span><span class="stat-value">${dig.total}</span></div>
        <div class="stat-row"><span class="stat-label">Perfect</span><span class="stat-value good">${dig.perfect}</span></div>
        <div class="stat-row"><span class="stat-label">Errors</span><span class="stat-value bad">${dig.digErrors}</span></div>
      </div>
    `;
  }

  function renderAttackStats(stats, match, filters) {
    let html = '';
    for (const side of ['home', 'away']) {
      const s = stats[side];
      html += `
        <div class="stats-section-header">${esc(s.teamName)} - Attack by Player</div>
        <div class="stats-table-container">
          <table class="stats-table">
            <thead><tr><th>#</th><th>Player</th><th>Total</th><th>Kills</th><th>Errors</th><th>Blocked</th><th>Kill %</th><th>Eff %</th><th>Pos</th><th>Neg</th></tr></thead>
            <tbody>
              ${s.playerStats.filter(p => p.attack.total > 0).map(p => `<tr>
                <td>${p.number}</td><td class="player-name-cell">${esc(p.name)}</td>
                <td>${p.attack.total}</td><td>${p.attack.kills}</td><td>${p.attack.errors}</td><td>${p.attack.blocked || 0}</td>
                <td>${p.attack.killPct}%</td><td>${p.attack.efficiency}%</td><td>${p.attack.positive}</td><td>${p.attack.negative}</td>
              </tr>`).join('')}
              <tr class="team-total-row"><td></td><td class="player-name-cell">TOTAL</td>
                <td>${s.attack.total}</td><td>${s.attack.kills}</td><td>${s.attack.errors}</td><td>${s.attack.blocked || 0}</td>
                <td>${s.attack.killPct}%</td><td>${s.attack.efficiency}%</td><td>${s.attack.positive}</td><td>${s.attack.negative}</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;

      // Attack combo breakdown
      const teamKey = side === 'home' ? '*' : 'a';
      const comboStats = calculator.calculateAttackComboBreakdown(match, { ...filters, team: teamKey });
      if (comboStats.length > 0) {
        html += `
          <div class="stats-section-header">${esc(s.teamName)} - Attack by Combination</div>
          <div class="stats-table-container">
            <table class="stats-table">
              <thead><tr><th>Combo</th><th>Total</th><th>Kills</th><th>Errors</th><th>Blocked</th><th>Kill %</th><th>Eff %</th></tr></thead>
              <tbody>
                ${comboStats.map(c => `<tr>
                  <td style="font-weight:700; color:var(--accent)">${esc(c.code)}</td>
                  <td>${c.total}</td><td>${c.kills}</td><td>${c.errors}</td><td>${c.blocked}</td>
                  <td>${c.killPct}%</td><td>${c.efficiency}%</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        `;
      }
    }
    return html;
  }

  function renderServeStats(stats, match, filters) {
    let html = '';
    for (const side of ['home', 'away']) {
      const s = stats[side];
      html += `
        <div class="stats-section-header">${esc(s.teamName)} - Serve by Player</div>
        <div class="stats-table-container">
          <table class="stats-table">
            <thead><tr><th>#</th><th>Player</th><th>Total</th><th>Aces</th><th>Errors</th><th>Ace %</th><th>Error %</th><th>Positive</th><th>Negative</th><th>OK</th></tr></thead>
            <tbody>
              ${s.playerStats.filter(p => p.serve.total > 0).map(p => `<tr>
                <td>${p.number}</td><td class="player-name-cell">${esc(p.name)}</td>
                <td>${p.serve.total}</td><td>${p.serve.aces}</td><td>${p.serve.errors}</td>
                <td>${p.serve.acePct}%</td><td>${p.serve.errorPct}%</td><td>${p.serve.positive}</td><td>${p.serve.negative}</td><td>${p.serve.ok}</td>
              </tr>`).join('')}
              <tr class="team-total-row"><td></td><td class="player-name-cell">TOTAL</td>
                <td>${s.serve.total}</td><td>${s.serve.aces}</td><td>${s.serve.errors}</td>
                <td>${s.serve.acePct}%</td><td>${s.serve.errorPct}%</td><td>${s.serve.positive}</td><td>${s.serve.negative}</td><td>${s.serve.ok}</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;

      // Serve type breakdown
      const teamKey = side === 'home' ? '*' : 'a';
      const typeStats = calculator.calculateServeTypeBreakdown(match, { ...filters, team: teamKey });
      if (typeStats.length > 0) {
        html += `
          <div class="stats-section-header">${esc(s.teamName)} - Serve by Type</div>
          <div class="stats-table-container">
            <table class="stats-table">
              <thead><tr><th>Type</th><th>Total</th><th>Aces</th><th>Errors</th><th>Ace %</th><th>Error %</th></tr></thead>
              <tbody>
                ${typeStats.map(t => `<tr>
                  <td style="font-weight:700; color:var(--accent)">${esc(t.code)}</td>
                  <td>${t.total}</td><td>${t.aces}</td><td>${t.errors}</td>
                  <td>${t.acePct}%</td><td>${t.errorPct}%</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        `;
      }
    }
    return html;
  }

  function renderReceptionStats(stats) {
    let html = '';
    for (const side of ['home', 'away']) {
      const s = stats[side];
      html += `
        <div class="stats-section-header">${esc(s.teamName)} - Reception Statistics</div>
        <div class="stats-table-container">
          <table class="stats-table">
            <thead><tr><th>#</th><th>Player</th><th>Total</th><th># Perf</th><th>+ Pos</th><th>! OK</th><th>- Neg</th><th>/ Poor</th><th>= Err</th><th>Rating</th><th>Pos %</th></tr></thead>
            <tbody>
              ${s.playerStats.filter(p => p.reception.total > 0).map(p => `<tr>
                <td>${p.number}</td><td class="player-name-cell">${esc(p.name)}</td>
                <td>${p.reception.total}</td><td>${p.reception.perfect}</td><td>${p.reception.positive}</td><td>${p.reception.ok}</td>
                <td>${p.reception.negative}</td><td>${p.reception.poor}</td><td>${p.reception.errors}</td>
                <td>${p.reception.passRating}</td><td>${p.reception.positivePct}%</td>
              </tr>`).join('')}
              <tr class="team-total-row"><td></td><td class="player-name-cell">TOTAL</td>
                <td>${s.reception.total}</td><td>${s.reception.perfect}</td><td>${s.reception.positive}</td><td>${s.reception.ok}</td>
                <td>${s.reception.negative}</td><td>${s.reception.poor}</td><td>${s.reception.errors}</td>
                <td>${s.reception.passRating}</td><td>${s.reception.positivePct}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    }
    return html;
  }

  function renderBlockDigStats(stats) {
    let html = '';
    for (const side of ['home', 'away']) {
      const s = stats[side];
      html += `
        <div class="stats-section-header">${esc(s.teamName)} - Block</div>
        <div class="stats-table-container">
          <table class="stats-table">
            <thead><tr><th>#</th><th>Player</th><th>Total</th><th>Kill Blocks</th><th>Touches</th><th>Errors</th></tr></thead>
            <tbody>
              ${s.playerStats.filter(p => p.block.total > 0).map(p => `<tr>
                <td>${p.number}</td><td class="player-name-cell">${esc(p.name)}</td>
                <td>${p.block.total}</td><td>${p.block.soloBlocks}</td><td>${p.block.touches}</td><td>${p.block.blockErrors}</td>
              </tr>`).join('')}
              <tr class="team-total-row"><td></td><td class="player-name-cell">TOTAL</td>
                <td>${s.block.total}</td><td>${s.block.soloBlocks}</td><td>${s.block.touches}</td><td>${s.block.blockErrors}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="stats-section-header">${esc(s.teamName)} - Dig</div>
        <div class="stats-table-container">
          <table class="stats-table">
            <thead><tr><th>#</th><th>Player</th><th>Total</th><th>Perfect</th><th>Good</th><th>OK</th><th>Negative</th><th>Errors</th></tr></thead>
            <tbody>
              ${s.playerStats.filter(p => p.dig.total > 0).map(p => `<tr>
                <td>${p.number}</td><td class="player-name-cell">${esc(p.name)}</td>
                <td>${p.dig.total}</td><td>${p.dig.perfect}</td><td>${p.dig.good}</td><td>${p.dig.ok}</td><td>${p.dig.negative}</td><td>${p.dig.digErrors}</td>
              </tr>`).join('')}
              <tr class="team-total-row"><td></td><td class="player-name-cell">TOTAL</td>
                <td>${s.dig.total}</td><td>${s.dig.perfect}</td><td>${s.dig.good}</td><td>${s.dig.ok}</td><td>${s.dig.negative}</td><td>${s.dig.digErrors}</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    }
    return html;
  }

  // ==================== ROTATION STATS ====================
  function renderRotationStats(match, filters) {
    let html = '';
    for (const side of ['home', 'away']) {
      const teamKey = side === 'home' ? '*' : 'a';
      const teamName = side === 'home' ? match.homeTeam.name : match.awayTeam.name;
      const rotStats = calculator.calculatePerRotationStats(match, teamKey, filters);

      html += `
        <div class="stats-section-header">${esc(teamName)} - Stats by Rotation</div>
        <div class="stats-table-container">
          <table class="stats-table">
            <thead><tr>
              <th>Rot</th><th>Atk Tot</th><th>Atk K%</th><th>Atk Eff%</th>
              <th>Srv Tot</th><th>Srv Ace%</th>
              <th>Rec Tot</th><th>Rec Rtg</th>
              <th>Blk Kills</th>
              <th>SO Won</th><th>SO Tot</th><th>SO %</th>
            </tr></thead>
            <tbody>
              ${rotStats.map(r => `<tr>
                <td style="font-weight:700;">R${r.rotation}</td>
                <td>${r.attack.total}</td><td>${r.attack.killPct}%</td><td>${r.attack.efficiency}%</td>
                <td>${r.serve.total}</td><td>${r.serve.acePct}%</td>
                <td>${r.reception.total}</td><td>${r.reception.passRating}</td>
                <td>${r.block.soloBlocks}</td>
                <td>${r.sideout.won}</td><td>${r.sideout.total}</td><td>${r.sideout.pct}%</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
    return html;
  }

  // ==================== MATCH FLOW ====================
  function renderMatchFlow(match, filters) {
    const rallies = (match.rallies || []).filter(r => {
      if (filters.setNumber && r.setNumber !== filters.setNumber) return false;
      return r.pointWonBy !== null;
    });

    if (rallies.length === 0) {
      return '<div class="empty-state"><h3>No completed rallies</h3><p>Score some points to see the match flow chart.</p></div>';
    }

    // Build data points
    let homeScore = 0, awayScore = 0;
    const points = [{ x: 0, diff: 0, set: rallies[0]?.setNumber || 1 }];
    const setBoundaries = [];
    let prevSet = rallies[0]?.setNumber || 1;
    let consecutiveHome = 0, consecutiveAway = 0;
    const runs = [];

    for (let i = 0; i < rallies.length; i++) {
      const r = rallies[i];
      if (r.setNumber !== prevSet) {
        setBoundaries.push({ x: i, homeScore, awayScore, set: prevSet });
        homeScore = 0;
        awayScore = 0;
        consecutiveHome = 0;
        consecutiveAway = 0;
        prevSet = r.setNumber;
      }
      if (r.pointWonBy === '*') {
        homeScore++;
        consecutiveHome++;
        if (consecutiveAway > 0) consecutiveAway = 0;
        if (consecutiveHome === 3) runs.push({ startX: i - 2, endX: i, team: '*' });
        else if (consecutiveHome > 3) runs[runs.length - 1].endX = i;
      } else {
        awayScore++;
        consecutiveAway++;
        if (consecutiveHome > 0) consecutiveHome = 0;
        if (consecutiveAway === 3) runs.push({ startX: i - 2, endX: i, team: 'a' });
        else if (consecutiveAway > 3) runs[runs.length - 1].endX = i;
      }
      points.push({ x: i + 1, diff: homeScore - awayScore, set: r.setNumber });
    }

    // SVG
    const svgWidth = Math.max(700, rallies.length * 6 + 100);
    const svgHeight = 320;
    const pad = { top: 35, right: 50, bottom: 45, left: 55 };
    const chartW = svgWidth - pad.left - pad.right;
    const chartH = svgHeight - pad.top - pad.bottom;

    const maxDiff = Math.max(Math.abs(Math.min(...points.map(p => p.diff))), Math.max(...points.map(p => p.diff)), 3);
    const xS = (x) => pad.left + (x / Math.max(rallies.length, 1)) * chartW;
    const yS = (d) => pad.top + chartH / 2 - (d / maxDiff) * (chartH / 2);

    const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xS(p.x).toFixed(1)},${yS(p.diff).toFixed(1)}`).join(' ');
    const zeroY = yS(0);

    const areaPath = pathD + ` L${xS(points[points.length - 1].x).toFixed(1)},${zeroY} L${xS(0)},${zeroY} Z`;

    let svg = `<svg width="100%" viewBox="0 0 ${svgWidth} ${svgHeight}" style="background: var(--bg-card); border-radius: var(--radius); border: 1px solid var(--border);">`;

    svg += `<defs>
      <clipPath id="clip-above"><rect x="${pad.left}" y="${pad.top}" width="${chartW}" height="${zeroY - pad.top}"/></clipPath>
      <clipPath id="clip-below"><rect x="${pad.left}" y="${zeroY}" width="${chartW}" height="${pad.top + chartH - zeroY}"/></clipPath>
    </defs>`;

    // Filled areas
    svg += `<path d="${areaPath}" clip-path="url(#clip-above)" fill="rgba(52,152,219,0.12)" stroke="none"/>`;
    svg += `<path d="${areaPath}" clip-path="url(#clip-below)" fill="rgba(231,76,60,0.12)" stroke="none"/>`;

    // Grid lines
    for (let d = -maxDiff; d <= maxDiff; d++) {
      if (d === 0) continue;
      const y = yS(d);
      if (y >= pad.top && y <= pad.top + chartH) {
        svg += `<line x1="${pad.left}" y1="${y}" x2="${pad.left + chartW}" y2="${y}" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>`;
      }
    }

    // Zero line
    svg += `<line x1="${pad.left}" y1="${zeroY}" x2="${pad.left + chartW}" y2="${zeroY}" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="4,4"/>`;

    // Scoring runs
    for (const run of runs) {
      const x1 = xS(run.startX + 1);
      const x2 = xS(run.endX + 1);
      const color = run.team === '*' ? 'rgba(52,152,219,0.15)' : 'rgba(231,76,60,0.15)';
      svg += `<rect x="${x1}" y="${pad.top}" width="${Math.max(x2 - x1, 2)}" height="${chartH}" fill="${color}" rx="2"/>`;
    }

    // Set boundaries
    for (const sb of setBoundaries) {
      const x = xS(sb.x);
      svg += `<line x1="${x}" y1="${pad.top}" x2="${x}" y2="${pad.top + chartH}" stroke="var(--warning)" stroke-width="1.5" stroke-dasharray="6,3"/>`;
      svg += `<text x="${x}" y="${pad.top - 8}" fill="var(--warning)" font-size="10" font-family="var(--font-sans)" text-anchor="middle">Set ${sb.set}: ${sb.homeScore}-${sb.awayScore}</text>`;
    }

    // Main lines (colored by side)
    svg += `<path d="${pathD}" clip-path="url(#clip-above)" fill="none" stroke="var(--home-color)" stroke-width="2.5"/>`;
    svg += `<path d="${pathD}" clip-path="url(#clip-below)" fill="none" stroke="var(--away-color)" stroke-width="2.5"/>`;
    // Draw on zero line too
    svg += `<path d="${pathD}" fill="none" stroke="var(--text-muted)" stroke-width="0.5" opacity="0.3"/>`;

    // Y-axis labels
    for (let d = -maxDiff; d <= maxDiff; d++) {
      const y = yS(d);
      if (y >= pad.top && y <= pad.top + chartH && d !== 0) {
        svg += `<text x="${pad.left - 8}" y="${y + 4}" fill="var(--text-muted)" font-size="10" font-family="var(--font-mono)" text-anchor="end">${d > 0 ? '+' : ''}${d}</text>`;
      }
    }
    svg += `<text x="${pad.left - 8}" y="${zeroY + 4}" fill="var(--text-secondary)" font-size="11" font-family="var(--font-mono)" text-anchor="end">0</text>`;

    // X-axis label
    svg += `<text x="${pad.left + chartW / 2}" y="${svgHeight - 8}" fill="var(--text-muted)" font-size="11" font-family="var(--font-sans)" text-anchor="middle">Rally (${rallies.length} total)</text>`;

    // Team labels
    svg += `<text x="${svgWidth - pad.right + 8}" y="${pad.top + 12}" fill="var(--home-color)" font-size="11" font-family="var(--font-sans)" font-weight="600">${esc(match.homeTeam.name)}</text>`;
    svg += `<text x="${svgWidth - pad.right + 8}" y="${pad.top + chartH - 4}" fill="var(--away-color)" font-size="11" font-family="var(--font-sans)" font-weight="600">${esc(match.awayTeam.name)}</text>`;

    svg += '</svg>';

    return `
      <div style="overflow-x: auto; padding: 8px 0;">
        <h3 style="margin-bottom: 8px;">Match Flow - Point Differential</h3>
        <p style="font-size: 12px; color: var(--text-secondary); margin-bottom: 12px;">
          Blue = home team leading &bull; Red = away team leading &bull; Shaded bands = scoring runs (3+ pts)
        </p>
        ${svg}
      </div>
    `;
  }

  // ==================== CODE SETTINGS SCREEN ====================
  function renderSettingsScreen(container) {
    const codes = state.codeSettings;

    container.innerHTML = `
      <div class="settings-container">
        <h2 style="margin-bottom: 20px;">Code Settings</h2>

        <div class="settings-section">
          <h3>Skill Evaluation Codes</h3>
          <p style="font-size:13px; color:var(--text-secondary); margin-bottom:16px;">
            Define what each evaluation symbol means for each skill. These determine how statistics are calculated.
          </p>
          ${codes.skills.map((skill, si) => `
            <details ${si === 0 ? 'open' : ''} style="margin-bottom: 12px;">
              <summary style="cursor:pointer; font-weight:600; font-size:14px; padding:8px 0;">
                <span class="settings-code">${skill.code}</span> - ${skill.label}
              </summary>
              <table class="settings-table">
                <thead><tr><th style="width:60px">Code</th><th>Label</th><th style="width:100px">Short</th><th style="width:80px">Value</th><th style="width:60px">Point?</th><th style="width:60px">Error?</th></tr></thead>
                <tbody>
                  ${skill.evaluations.map((ev, ei) => `<tr>
                    <td><span class="settings-code">${ev.code}</span></td>
                    <td><input type="text" class="eval-label-input" data-skill="${si}" data-eval="${ei}" value="${esc(ev.label)}"></td>
                    <td><input type="text" class="eval-short-input" data-skill="${si}" data-eval="${ei}" value="${esc(ev.shortLabel)}"></td>
                    <td><input type="number" class="eval-value-input" data-skill="${si}" data-eval="${ei}" value="${ev.value}" step="0.5" min="0" max="4"></td>
                    <td><input type="checkbox" class="eval-point-input" data-skill="${si}" data-eval="${ei}" ${ev.isPoint ? 'checked' : ''}></td>
                    <td><input type="checkbox" class="eval-error-input" data-skill="${si}" data-eval="${ei}" ${ev.isError ? 'checked' : ''}></td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </details>
          `).join('')}
        </div>

        <div class="settings-section">
          <h3>Attack Combination Codes</h3>
          <table class="settings-table">
            <thead><tr><th style="width:80px">Code</th><th>Label</th><th style="width:80px">Tempo</th><th>Description</th><th style="width:40px"></th></tr></thead>
            <tbody id="attack-combo-tbody">
              ${codes.attackCombinations.map((combo, ci) => `<tr>
                <td><input type="text" class="combo-code-input" data-index="${ci}" value="${esc(combo.code)}" maxlength="3" style="width:60px; font-family:var(--font-mono); font-weight:700;"></td>
                <td><input type="text" class="combo-label-input" data-index="${ci}" value="${esc(combo.label)}"></td>
                <td><select class="combo-tempo-input form-control" data-index="${ci}" style="padding:4px;">
                  <option value="H" ${combo.tempo === 'H' ? 'selected' : ''}>High</option>
                  <option value="Q" ${combo.tempo === 'Q' ? 'selected' : ''}>Quick</option>
                  <option value="M" ${combo.tempo === 'M' ? 'selected' : ''}>Medium</option>
                  <option value="U" ${combo.tempo === 'U' ? 'selected' : ''}>Super</option>
                  <option value="O" ${combo.tempo === 'O' ? 'selected' : ''}>Other</option>
                  <option value="N" ${combo.tempo === 'N' ? 'selected' : ''}>None</option>
                </select></td>
                <td><input type="text" class="combo-desc-input" data-index="${ci}" value="${esc(combo.description)}"></td>
                <td><button class="btn-icon remove-combo-btn" data-index="${ci}" title="Remove">\u2715</button></td>
              </tr>`).join('')}
            </tbody>
          </table>
          <button class="btn btn-sm" id="add-combo-btn" style="margin-top:8px;">+ Add Combination</button>
        </div>

        <div class="settings-section">
          <h3>Serve Type Codes</h3>
          <table class="settings-table">
            <thead><tr><th style="width:80px">Code</th><th>Label</th><th style="width:40px"></th></tr></thead>
            <tbody id="serve-type-tbody">
              ${codes.serveTypes.map((st, si) => `<tr>
                <td><input type="text" class="stype-code-input" data-index="${si}" value="${esc(st.code)}" maxlength="2" style="width:60px; font-family:var(--font-mono); font-weight:700;"></td>
                <td><input type="text" class="stype-label-input" data-index="${si}" value="${esc(st.label)}"></td>
                <td><button class="btn-icon remove-stype-btn" data-index="${si}" title="Remove">\u2715</button></td>
              </tr>`).join('')}
            </tbody>
          </table>
          <button class="btn btn-sm" id="add-stype-btn" style="margin-top:8px;">+ Add Serve Type</button>
        </div>

        <div class="settings-section">
          <h3>Compound Codes Reference</h3>
          <p style="font-size:13px; color:var(--text-secondary); margin-bottom:12px;">
            Compound codes let you enter two linked actions in one code, separated by a dot (.).
            The second action's evaluation automatically maps to the first action's evaluation.
          </p>
          <table class="settings-table" style="font-size:13px;">
            <thead><tr><th>Pair</th><th>Example Input</th><th>Expands To</th></tr></thead>
            <tbody>
              <tr>
                <td><strong>Serve → Reception</strong></td>
                <td><code>*01SQ16.05=</code></td>
                <td>Home #1 Serve Ace + Away #5 Reception Error</td>
              </tr>
              <tr>
                <td><strong>Attack → Block</strong></td>
                <td><code>*08AV6#.09/</code></td>
                <td>Home #8 Attack Kill + Away #9 Block Poor</td>
              </tr>
              <tr>
                <td><strong>Attack → Dig</strong></td>
                <td><code>*08AV6.09D+</code></td>
                <td>Home #8 Attack Neg + Away #9 Dig Good</td>
              </tr>
            </tbody>
          </table>
          <p style="font-size:12px; color:var(--text-secondary); margin-top:8px;">
            <strong>Eval mapping:</strong> The second action's eval determines the first's.
            E.g., reception error (=) means serve ace (#). You can also just provide the secondary eval and let
            the primary eval be inferred, or provide the primary eval and let the secondary be inferred.
          </p>
        </div>

        <div class="settings-section">
          <h3>Attack Combo System Reference</h3>
          <p style="font-size:13px; color:var(--text-secondary); margin-bottom:12px;">
            Two-character codes: <strong>1st char</strong> = tempo/type, <strong>2nd char</strong> = origin zone.
          </p>
          <table class="settings-table" style="font-size:13px;">
            <thead><tr><th style="width:60px">Char</th><th>Meaning</th></tr></thead>
            <tbody>
              <tr><td><code>V</code></td><td>High/slow tempo (high-arc sets)</td></tr>
              <tr><td><code>G</code></td><td>Medium/faster tempo (flatter arc)</td></tr>
              <tr><td><code>W</code></td><td>Quick near setter (A-quick, C-quick/reverse)</td></tr>
              <tr><td><code>C</code></td><td>Quick away from setter (B-shoot, D-slide)</td></tr>
            </tbody>
          </table>
          <p style="font-size:12px; color:var(--text-secondary); margin-top:8px;">
            <strong>Origin zones:</strong> 1-6 = front court zones, 0 = zone 3 reverse,
            7/8/9 = back row left/center/right, D = between 7&amp;8, F = between 8&amp;9
          </p>
        </div>

        <div class="settings-actions">
          <button class="btn btn-danger" id="reset-codes-btn">Reset to Defaults</button>
          <button class="btn btn-primary" id="save-codes-btn">Save Settings</button>
        </div>
      </div>
    `;

    // Wire up all settings event listeners
    container.querySelectorAll('.eval-label-input').forEach(input => {
      input.addEventListener('change', (e) => { codes.skills[parseInt(e.target.dataset.skill)].evaluations[parseInt(e.target.dataset.eval)].label = e.target.value; });
    });
    container.querySelectorAll('.eval-short-input').forEach(input => {
      input.addEventListener('change', (e) => { codes.skills[parseInt(e.target.dataset.skill)].evaluations[parseInt(e.target.dataset.eval)].shortLabel = e.target.value; });
    });
    container.querySelectorAll('.eval-value-input').forEach(input => {
      input.addEventListener('change', (e) => { codes.skills[parseInt(e.target.dataset.skill)].evaluations[parseInt(e.target.dataset.eval)].value = parseFloat(e.target.value); });
    });
    container.querySelectorAll('.eval-point-input').forEach(input => {
      input.addEventListener('change', (e) => { codes.skills[parseInt(e.target.dataset.skill)].evaluations[parseInt(e.target.dataset.eval)].isPoint = e.target.checked; });
    });
    container.querySelectorAll('.eval-error-input').forEach(input => {
      input.addEventListener('change', (e) => { codes.skills[parseInt(e.target.dataset.skill)].evaluations[parseInt(e.target.dataset.eval)].isError = e.target.checked; });
    });

    container.querySelectorAll('.combo-code-input').forEach(input => {
      input.addEventListener('change', (e) => { codes.attackCombinations[parseInt(e.target.dataset.index)].code = e.target.value.toUpperCase(); });
    });
    container.querySelectorAll('.combo-label-input').forEach(input => {
      input.addEventListener('change', (e) => { codes.attackCombinations[parseInt(e.target.dataset.index)].label = e.target.value; });
    });
    container.querySelectorAll('.combo-tempo-input').forEach(input => {
      input.addEventListener('change', (e) => { codes.attackCombinations[parseInt(e.target.dataset.index)].tempo = e.target.value; });
    });
    container.querySelectorAll('.combo-desc-input').forEach(input => {
      input.addEventListener('change', (e) => { codes.attackCombinations[parseInt(e.target.dataset.index)].description = e.target.value; });
    });
    container.querySelectorAll('.remove-combo-btn').forEach(btn => {
      btn.addEventListener('click', () => { codes.attackCombinations.splice(parseInt(btn.dataset.index), 1); renderSettingsScreen(container); });
    });
    document.getElementById('add-combo-btn').addEventListener('click', () => {
      codes.attackCombinations.push({ code: 'XX', label: 'New Combination', tempo: 'Q', description: '' });
      renderSettingsScreen(container);
    });

    container.querySelectorAll('.stype-code-input').forEach(input => {
      input.addEventListener('change', (e) => { codes.serveTypes[parseInt(e.target.dataset.index)].code = e.target.value.toUpperCase(); });
    });
    container.querySelectorAll('.stype-label-input').forEach(input => {
      input.addEventListener('change', (e) => { codes.serveTypes[parseInt(e.target.dataset.index)].label = e.target.value; });
    });
    container.querySelectorAll('.remove-stype-btn').forEach(btn => {
      btn.addEventListener('click', () => { codes.serveTypes.splice(parseInt(btn.dataset.index), 1); renderSettingsScreen(container); });
    });
    document.getElementById('add-stype-btn').addEventListener('click', () => {
      codes.serveTypes.push({ code: 'X', label: 'New Serve Type' });
      renderSettingsScreen(container);
    });

    document.getElementById('save-codes-btn').addEventListener('click', async () => {
      state.codeSettings = codes;
      parser.updateSettings(codes);
      await apiCall('save_code_settings', JSON.stringify(codes));
      if (state.currentMatch) {
        state.currentMatch.codeSettings = codes;
        await saveCurrentMatch();
      }
      showToast('Code settings saved', 'success');
    });

    document.getElementById('reset-codes-btn').addEventListener('click', () => {
      if (confirm('Reset all codes to defaults? Custom changes will be lost.')) {
        state.codeSettings = getDefaultCodes();
        parser.updateSettings(state.codeSettings);
        showToast('Codes reset to defaults', 'info');
        renderSettingsScreen(container);
      }
    });
  }

  // ==================== UTILITIES ====================
  function esc(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function downloadText(text, filename, mimeType) {
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ==================== INIT ====================
  async function init() {
    const settingsResult = await apiCall('load_code_settings');
    if (settingsResult.success && settingsResult.settings) {
      state.codeSettings = settingsResult.settings;
      parser.updateSettings(state.codeSettings);
    }

    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.screen));
    });

    document.getElementById('nav-home').addEventListener('click', () => navigateTo('home'));
    navigateTo('home');
  }

  if (window.pywebview) {
    init();
  } else {
    window.addEventListener('pywebviewready', init);
    setTimeout(() => {
      if (!window._dvInitialized) {
        window._dvInitialized = true;
        init();
      }
    }, 500);
  }

  window.addEventListener('pywebviewready', () => {
    if (!window._dvInitialized) {
      window._dvInitialized = true;
      init();
    }
  });
})();
