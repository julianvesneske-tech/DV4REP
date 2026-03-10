// DataVolley Scout - Main Application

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
  };

  const parser = new CodeParser(state.codeSettings);
  const calculator = new StatsCalculator(state.codeSettings);

  // ==================== API HELPERS ====================
  async function apiCall(method, ...args) {
    if (window.pywebview && window.pywebview.api) {
      const result = await window.pywebview.api[method](...args);
      return JSON.parse(result);
    }
    // Fallback: localStorage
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

    // Update nav buttons
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.screen === screen);
    });

    // Show/hide match-dependent nav buttons
    const hasMatch = !!state.currentMatch;
    document.querySelector('[data-screen="setup"]').style.display = hasMatch ? '' : 'none';
    document.querySelector('[data-screen="coding"]').style.display = hasMatch ? '' : 'none';
    document.querySelector('[data-screen="stats"]').style.display = hasMatch ? '' : 'none';

    // Update match indicator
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

    document.getElementById('new-match-btn').addEventListener('click', () => {
      createNewMatch();
    });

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
      card.addEventListener('click', async () => {
        await loadMatch(card.dataset.id);
      });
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
      },
      bestOf: 5,
      sets: [],
      rallies: [],
      codeSettings: JSON.parse(JSON.stringify(state.codeSettings)),
    };
    state.currentSet = 1;
    state.currentRally = null;
    state.servingTeam = '*';
    navigateTo('setup');
  }

  async function loadMatch(id) {
    const result = await apiCall('load_match', id);
    if (result.success) {
      state.currentMatch = result.match;
      // Determine current set
      const sets = state.currentMatch.sets || [];
      state.currentSet = sets.length > 0 ? sets.length : 1;
      if (state.currentMatch.codeSettings) {
        state.codeSettings = state.currentMatch.codeSettings;
        parser.updateSettings(state.codeSettings);
      }
      navigateTo('coding');
    } else {
      showToast('Failed to load match: ' + result.error, 'error');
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
    document.getElementById('match-date').addEventListener('change', (e) => {
      match.date = e.target.value;
    });
    document.getElementById('match-location').addEventListener('change', (e) => {
      match.location = e.target.value;
    });
    document.getElementById('match-bestof').addEventListener('change', (e) => {
      match.bestOf = parseInt(e.target.value);
    });

    // Team name inputs
    container.querySelectorAll('.team-name-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const team = e.target.dataset.team === 'home' ? match.homeTeam : match.awayTeam;
        team.name = e.target.value;
      });
    });

    // Player inputs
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

    // Add player buttons
    container.querySelectorAll('.add-player-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const team = btn.dataset.team === 'home' ? match.homeTeam : match.awayTeam;
        const maxNum = Math.max(...team.players.map(p => p.number), 0);
        team.players.push({ number: maxNum + 1, name: '', position: '' });
        renderSetupScreen(container);
      });
    });

    // Remove player buttons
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

    document.getElementById('cancel-setup-btn').addEventListener('click', () => {
      navigateTo('home');
    });

    document.getElementById('start-match-btn').addEventListener('click', async () => {
      // Validate
      if (!match.homeTeam.name.trim() || !match.awayTeam.name.trim()) {
        showToast('Please enter team names', 'error');
        return;
      }
      // Initialize match state
      if (!match.rallies) match.rallies = [];
      if (!match.sets) match.sets = [];
      state.currentSet = 1;
      state.servingTeam = '*';
      state.currentRally = null;
      await saveCurrentMatch();
      showToast('Match saved', 'success');
      navigateTo('coding');
    });
  }

  function renderTeamSetup(side, team) {
    const colorClass = side;
    const positions = ['OH', 'MB', 'S', 'OPP', 'L', 'OH2', 'MB2', ''];

    return `
      <div class="team-panel ${colorClass}">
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
                    ${positions.map(pos => `<option value="${pos}" ${p.position === pos ? 'selected' : ''}>${pos || '—'}</option>`).join('')}
                  </select>
                </td>
                <td><button class="btn-icon remove-player-btn" data-team="${side}" data-index="${i}" title="Remove">✕</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <button class="btn btn-sm add-player-btn" data-team="${side}">+ Add Player</button>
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
          </div>
          <span class="scoreboard-score score-home" id="home-score">${homeScore}</span>
          <div class="scoreboard-set">
            <span class="scoreboard-set-label">Set ${state.currentSet}</span>
            <div class="scoreboard-set-scores" id="set-scores">
              ${setScores.map(s => `<span>${s.home}-${s.away}</span>`).join(' ')}
            </div>
          </div>
          <span class="scoreboard-score score-away" id="away-score">${awayScore}</span>
          <div class="scoreboard-team">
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
              <input type="text" id="code-input" placeholder="Type code... (e.g. *19AX5#)" autocomplete="off" spellcheck="false">
              <button class="btn" id="submit-code-btn">Enter</button>
              <button class="btn" id="undo-btn" title="Undo last code">Undo</button>
            </div>
            <div class="code-preview" id="code-preview"></div>
          </div>

          <!-- Court diagram -->
          <div class="court-container">
            <div style="position: relative;">
              <div class="court" id="court-diagram">
                <div class="court-half" id="court-away">
                  <div class="court-zone" data-zone="4">4</div>
                  <div class="court-zone" data-zone="3">3</div>
                  <div class="court-zone" data-zone="2">2</div>
                  <div class="court-zone" data-zone="5">5</div>
                  <div class="court-zone" data-zone="6">6</div>
                  <div class="court-zone" data-zone="1">1</div>
                </div>
                <div class="court-half" id="court-home">
                  <div class="court-zone" data-zone="2">2</div>
                  <div class="court-zone" data-zone="3">3</div>
                  <div class="court-zone" data-zone="4">4</div>
                  <div class="court-zone" data-zone="1">1</div>
                  <div class="court-zone" data-zone="6">6</div>
                  <div class="court-zone" data-zone="5">5</div>
                </div>
              </div>
              <div class="court-net-label" style="position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); z-index:1;">— NET —</div>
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
      if (e.key === 'Enter') {
        submitCode(codeInput);
      }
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

    // Player buttons - insert team+number prefix into code input
    container.querySelectorAll('.player-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const team = btn.dataset.team;
        const num = String(btn.dataset.number).padStart(2, '0');
        codeInput.value = team + num;
        codeInput.focus();
        previewCode(codeInput);
      });
    });

    // Code list click to select/edit
    container.querySelectorAll('.code-entry[data-index]').forEach(entry => {
      entry.addEventListener('click', () => {
        const idx = parseInt(entry.dataset.index);
        state.selectedCodeIndex = idx;
        container.querySelectorAll('.code-entry').forEach(e => e.classList.remove('selected'));
        entry.classList.add('selected');
      });
    });

    // Court zone clicks
    container.querySelectorAll('.court-zone').forEach(zone => {
      zone.addEventListener('click', () => {
        const zoneNum = zone.dataset.zone;
        const input = document.getElementById('code-input');
        input.value += zoneNum;
        input.focus();
        previewCode(input);
      });
    });
  }

  function previewCode(input) {
    const preview = document.getElementById('code-preview');
    const raw = input.value.trim();
    if (!raw) {
      preview.textContent = 'Format: [team *|a][player ##][skill S|R|A|B|D|E|F][type][eval #|+|!|-|/|=][zones]';
      preview.className = 'code-preview';
      input.className = '';
      input.id = 'code-input';
      return;
    }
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
    input.id = 'code-input';
  }

  function submitCode(input) {
    const raw = input.value.trim();
    if (!raw) return;

    const action = parser.parse(raw);
    if (!action.valid) {
      showToast(action.error, 'error');
      return;
    }

    // Validate against roster
    const validated = parser.validateAgainstRosters(action, state.currentMatch.homeTeam, state.currentMatch.awayTeam);
    if (validated.warning) {
      showToast(validated.warning, 'info');
    }

    // Ensure current rally exists
    if (!state.currentRally) {
      startNewRally();
    }

    // Add action to current rally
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
      // Point for the acting team
      awardPoint(action.team);
    } else if (parser.isErrorPoint(action)) {
      // Point for the opposing team
      const opposingTeam = action.team === '*' ? 'a' : '*';
      awardPoint(opposingTeam);
    }

    // Clear input
    input.value = '';
    previewCode(input);

    // Auto-save periodically
    saveCurrentMatch();

    // Re-render the code list and update court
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

    // Switch serve if the receiving team wins the point
    if (team !== state.servingTeam) {
      state.servingTeam = team;
    }

    // Start a new rally for the next play
    startNewRally();
    updateScoreboard();
    saveCurrentMatch();
  }

  function endCurrentSet() {
    const homeScore = getCurrentScore('*');
    const awayScore = getCurrentScore('a');

    const winner = homeScore > awayScore ? '*' : 'a';
    const match = state.currentMatch;
    if (!match.sets) match.sets = [];

    match.sets.push({
      setNumber: state.currentSet,
      homeScore,
      awayScore,
      winner,
    });

    state.currentSet++;
    state.currentRally = null;

    // Switch first serve for new set
    state.servingTeam = state.servingTeam === '*' ? 'a' : '*';

    showToast(`Set ${state.currentSet - 1} ended: ${homeScore}-${awayScore}`, 'info');
    saveCurrentMatch();
    updateScoreboard();
    updateCodeList();
  }

  function undoLastCode() {
    const match = state.currentMatch;
    if (!match.rallies || match.rallies.length === 0) return;

    // Find the last rally with actions
    for (let i = match.rallies.length - 1; i >= 0; i--) {
      const rally = match.rallies[i];
      if (rally.actions && rally.actions.length > 0) {
        const removed = rally.actions.pop();

        // If the rally's point was awarded by this action, undo the point too
        if (rally.actions.length === 0 && rally.pointWonBy) {
          rally.pointWonBy = null;
        }

        // If the rally is now empty and was auto-created, remove it
        if (rally.actions.length === 0 && i === match.rallies.length - 1) {
          // Keep the rally but clear it - or remove empty trailing rallies
          if (match.rallies.length > 1) {
            match.rallies.pop();
            state.currentRally = match.rallies[match.rallies.length - 1];
          }
        }

        showToast(`Undone: ${removed.code}`, 'info');
        updateCodeList();
        updateScoreboard();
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
      if (rally.setNumber === state.currentSet && rally.pointWonBy === team) {
        score++;
      }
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
        html += `<div class="code-entry rally-separator">${rally.pointWonBy ? `Rally #${rally.id} (${rallyScore})` : `Rally #${rally.id}`}</div>`;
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
      // Scroll to bottom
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
        </div>

        <div id="stats-content">
          ${renderStatsSummary(stats)}
        </div>
      </div>
    `;

    // Tab switching
    container.querySelectorAll('.stats-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        container.querySelectorAll('.stats-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const content = document.getElementById('stats-content');
        const setFilter = document.getElementById('stats-set-filter').value;
        const filters = setFilter ? { setNumber: parseInt(setFilter) } : {};
        const filteredStats = calculator.calculateMatchStats(match, filters);
        switch (tab.dataset.tab) {
          case 'summary': content.innerHTML = renderStatsSummary(filteredStats); break;
          case 'attack': content.innerHTML = renderAttackStats(filteredStats); break;
          case 'serve': content.innerHTML = renderServeStats(filteredStats); break;
          case 'reception': content.innerHTML = renderReceptionStats(filteredStats); break;
          case 'block': content.innerHTML = renderBlockDigStats(filteredStats); break;
        }
      });
    });

    // Set filter
    document.getElementById('stats-set-filter').addEventListener('change', () => {
      const activeTab = container.querySelector('.stats-tab.active');
      if (activeTab) activeTab.click();
    });

    // Export
    document.getElementById('export-stats-btn').addEventListener('click', () => {
      const csv = calculator.toCSV(stats);
      downloadText(csv, `${match.homeTeam.name}_vs_${match.awayTeam.name}_stats.csv`, 'text/csv');
      showToast('CSV downloaded', 'success');
    });

    // Copy summary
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

  function renderAttackStats(stats) {
    let html = '';
    for (const side of ['home', 'away']) {
      const s = stats[side];
      html += `
        <div class="stats-section-header">${esc(s.teamName)} - Attack Statistics</div>
        <div class="stats-table-container">
          <table class="stats-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th>Total</th>
                <th>Kills</th>
                <th>Errors</th>
                <th>Blocked</th>
                <th>Kill %</th>
                <th>Eff %</th>
                <th>Pos</th>
                <th>Neg</th>
              </tr>
            </thead>
            <tbody>
              ${s.playerStats.filter(p => p.attack.total > 0).map(p => `
                <tr>
                  <td>${p.number}</td>
                  <td class="player-name-cell">${esc(p.name)}</td>
                  <td>${p.attack.total}</td>
                  <td>${p.attack.kills}</td>
                  <td>${p.attack.errors}</td>
                  <td>${p.attack.blocked || 0}</td>
                  <td>${p.attack.killPct}%</td>
                  <td>${p.attack.efficiency}%</td>
                  <td>${p.attack.positive}</td>
                  <td>${p.attack.negative}</td>
                </tr>
              `).join('')}
              <tr class="team-total-row">
                <td></td>
                <td class="player-name-cell">TOTAL</td>
                <td>${s.attack.total}</td>
                <td>${s.attack.kills}</td>
                <td>${s.attack.errors}</td>
                <td>${s.attack.blocked || 0}</td>
                <td>${s.attack.killPct}%</td>
                <td>${s.attack.efficiency}%</td>
                <td>${s.attack.positive}</td>
                <td>${s.attack.negative}</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    }
    return html;
  }

  function renderServeStats(stats) {
    let html = '';
    for (const side of ['home', 'away']) {
      const s = stats[side];
      html += `
        <div class="stats-section-header">${esc(s.teamName)} - Serve Statistics</div>
        <div class="stats-table-container">
          <table class="stats-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th>Total</th>
                <th>Aces</th>
                <th>Errors</th>
                <th>Ace %</th>
                <th>Error %</th>
                <th>Positive</th>
                <th>Negative</th>
                <th>OK</th>
              </tr>
            </thead>
            <tbody>
              ${s.playerStats.filter(p => p.serve.total > 0).map(p => `
                <tr>
                  <td>${p.number}</td>
                  <td class="player-name-cell">${esc(p.name)}</td>
                  <td>${p.serve.total}</td>
                  <td>${p.serve.aces}</td>
                  <td>${p.serve.errors}</td>
                  <td>${p.serve.acePct}%</td>
                  <td>${p.serve.errorPct}%</td>
                  <td>${p.serve.positive}</td>
                  <td>${p.serve.negative}</td>
                  <td>${p.serve.ok}</td>
                </tr>
              `).join('')}
              <tr class="team-total-row">
                <td></td>
                <td class="player-name-cell">TOTAL</td>
                <td>${s.serve.total}</td>
                <td>${s.serve.aces}</td>
                <td>${s.serve.errors}</td>
                <td>${s.serve.acePct}%</td>
                <td>${s.serve.errorPct}%</td>
                <td>${s.serve.positive}</td>
                <td>${s.serve.negative}</td>
                <td>${s.serve.ok}</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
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
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th>Total</th>
                <th># (Perfect)</th>
                <th>+ (Positive)</th>
                <th>! (OK)</th>
                <th>- (Negative)</th>
                <th>/ (Poor)</th>
                <th>= (Error)</th>
                <th>Rating</th>
                <th>Pos %</th>
              </tr>
            </thead>
            <tbody>
              ${s.playerStats.filter(p => p.reception.total > 0).map(p => `
                <tr>
                  <td>${p.number}</td>
                  <td class="player-name-cell">${esc(p.name)}</td>
                  <td>${p.reception.total}</td>
                  <td>${p.reception.perfect}</td>
                  <td>${p.reception.positive}</td>
                  <td>${p.reception.ok}</td>
                  <td>${p.reception.negative}</td>
                  <td>${p.reception.poor}</td>
                  <td>${p.reception.errors}</td>
                  <td>${p.reception.passRating}</td>
                  <td>${p.reception.positivePct}%</td>
                </tr>
              `).join('')}
              <tr class="team-total-row">
                <td></td>
                <td class="player-name-cell">TOTAL</td>
                <td>${s.reception.total}</td>
                <td>${s.reception.perfect}</td>
                <td>${s.reception.positive}</td>
                <td>${s.reception.ok}</td>
                <td>${s.reception.negative}</td>
                <td>${s.reception.poor}</td>
                <td>${s.reception.errors}</td>
                <td>${s.reception.passRating}</td>
                <td>${s.reception.positivePct}%</td>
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
        <div class="stats-section-header">${esc(s.teamName)} - Block Statistics</div>
        <div class="stats-table-container">
          <table class="stats-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th>Total</th>
                <th>Kill Blocks</th>
                <th>Touches</th>
                <th>Errors</th>
              </tr>
            </thead>
            <tbody>
              ${s.playerStats.filter(p => p.block.total > 0).map(p => `
                <tr>
                  <td>${p.number}</td>
                  <td class="player-name-cell">${esc(p.name)}</td>
                  <td>${p.block.total}</td>
                  <td>${p.block.soloBlocks}</td>
                  <td>${p.block.touches}</td>
                  <td>${p.block.blockErrors}</td>
                </tr>
              `).join('')}
              <tr class="team-total-row">
                <td></td>
                <td class="player-name-cell">TOTAL</td>
                <td>${s.block.total}</td>
                <td>${s.block.soloBlocks}</td>
                <td>${s.block.touches}</td>
                <td>${s.block.blockErrors}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="stats-section-header">${esc(s.teamName)} - Dig Statistics</div>
        <div class="stats-table-container">
          <table class="stats-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th>Total</th>
                <th>Perfect</th>
                <th>Good</th>
                <th>OK</th>
                <th>Negative</th>
                <th>Errors</th>
              </tr>
            </thead>
            <tbody>
              ${s.playerStats.filter(p => p.dig.total > 0).map(p => `
                <tr>
                  <td>${p.number}</td>
                  <td class="player-name-cell">${esc(p.name)}</td>
                  <td>${p.dig.total}</td>
                  <td>${p.dig.perfect}</td>
                  <td>${p.dig.good}</td>
                  <td>${p.dig.ok}</td>
                  <td>${p.dig.negative}</td>
                  <td>${p.dig.digErrors}</td>
                </tr>
              `).join('')}
              <tr class="team-total-row">
                <td></td>
                <td class="player-name-cell">TOTAL</td>
                <td>${s.dig.total}</td>
                <td>${s.dig.perfect}</td>
                <td>${s.dig.good}</td>
                <td>${s.dig.ok}</td>
                <td>${s.dig.negative}</td>
                <td>${s.dig.digErrors}</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    }
    return html;
  }

  // ==================== CODE SETTINGS SCREEN ====================
  function renderSettingsScreen(container) {
    const codes = state.codeSettings;

    container.innerHTML = `
      <div class="settings-container">
        <h2 style="margin-bottom: 20px;">Code Settings</h2>

        <!-- Skill evaluations -->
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
                <thead>
                  <tr>
                    <th style="width:60px">Code</th>
                    <th>Label</th>
                    <th style="width:100px">Short Label</th>
                    <th style="width:80px">Value</th>
                    <th style="width:60px">Point?</th>
                    <th style="width:60px">Error?</th>
                  </tr>
                </thead>
                <tbody>
                  ${skill.evaluations.map((ev, ei) => `
                    <tr>
                      <td><span class="settings-code">${ev.code}</span></td>
                      <td><input type="text" class="eval-label-input" data-skill="${si}" data-eval="${ei}" value="${esc(ev.label)}"></td>
                      <td><input type="text" class="eval-short-input" data-skill="${si}" data-eval="${ei}" value="${esc(ev.shortLabel)}"></td>
                      <td><input type="number" class="eval-value-input" data-skill="${si}" data-eval="${ei}" value="${ev.value}" step="0.5" min="0" max="4"></td>
                      <td><input type="checkbox" class="eval-point-input" data-skill="${si}" data-eval="${ei}" ${ev.isPoint ? 'checked' : ''}></td>
                      <td><input type="checkbox" class="eval-error-input" data-skill="${si}" data-eval="${ei}" ${ev.isError ? 'checked' : ''}></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </details>
          `).join('')}
        </div>

        <!-- Attack combinations -->
        <div class="settings-section">
          <h3>Attack Combination Codes</h3>
          <p style="font-size:13px; color:var(--text-secondary); margin-bottom:16px;">
            Define the attack combination codes used during coding. The code is typed as part of the attack action.
          </p>
          <table class="settings-table">
            <thead>
              <tr>
                <th style="width:80px">Code</th>
                <th>Label</th>
                <th style="width:80px">Tempo</th>
                <th>Description</th>
                <th style="width:40px"></th>
              </tr>
            </thead>
            <tbody id="attack-combo-tbody">
              ${codes.attackCombinations.map((combo, ci) => `
                <tr>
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
                  <td><button class="btn-icon remove-combo-btn" data-index="${ci}" title="Remove">✕</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <button class="btn btn-sm" id="add-combo-btn" style="margin-top:8px;">+ Add Combination</button>
        </div>

        <!-- Serve types -->
        <div class="settings-section">
          <h3>Serve Type Codes</h3>
          <table class="settings-table">
            <thead>
              <tr>
                <th style="width:80px">Code</th>
                <th>Label</th>
                <th style="width:40px"></th>
              </tr>
            </thead>
            <tbody id="serve-type-tbody">
              ${codes.serveTypes.map((st, si) => `
                <tr>
                  <td><input type="text" class="stype-code-input" data-index="${si}" value="${esc(st.code)}" maxlength="2" style="width:60px; font-family:var(--font-mono); font-weight:700;"></td>
                  <td><input type="text" class="stype-label-input" data-index="${si}" value="${esc(st.label)}"></td>
                  <td><button class="btn-icon remove-stype-btn" data-index="${si}" title="Remove">✕</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <button class="btn btn-sm" id="add-stype-btn" style="margin-top:8px;">+ Add Serve Type</button>
        </div>

        <div class="settings-actions">
          <button class="btn btn-danger" id="reset-codes-btn">Reset to Defaults</button>
          <button class="btn btn-primary" id="save-codes-btn">Save Settings</button>
        </div>
      </div>
    `;

    // Evaluation inputs
    container.querySelectorAll('.eval-label-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const si = parseInt(e.target.dataset.skill);
        const ei = parseInt(e.target.dataset.eval);
        codes.skills[si].evaluations[ei].label = e.target.value;
      });
    });
    container.querySelectorAll('.eval-short-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const si = parseInt(e.target.dataset.skill);
        const ei = parseInt(e.target.dataset.eval);
        codes.skills[si].evaluations[ei].shortLabel = e.target.value;
      });
    });
    container.querySelectorAll('.eval-value-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const si = parseInt(e.target.dataset.skill);
        const ei = parseInt(e.target.dataset.eval);
        codes.skills[si].evaluations[ei].value = parseFloat(e.target.value);
      });
    });
    container.querySelectorAll('.eval-point-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const si = parseInt(e.target.dataset.skill);
        const ei = parseInt(e.target.dataset.eval);
        codes.skills[si].evaluations[ei].isPoint = e.target.checked;
      });
    });
    container.querySelectorAll('.eval-error-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const si = parseInt(e.target.dataset.skill);
        const ei = parseInt(e.target.dataset.eval);
        codes.skills[si].evaluations[ei].isError = e.target.checked;
      });
    });

    // Attack combo inputs
    container.querySelectorAll('.combo-code-input').forEach(input => {
      input.addEventListener('change', (e) => {
        codes.attackCombinations[parseInt(e.target.dataset.index)].code = e.target.value.toUpperCase();
      });
    });
    container.querySelectorAll('.combo-label-input').forEach(input => {
      input.addEventListener('change', (e) => {
        codes.attackCombinations[parseInt(e.target.dataset.index)].label = e.target.value;
      });
    });
    container.querySelectorAll('.combo-tempo-input').forEach(input => {
      input.addEventListener('change', (e) => {
        codes.attackCombinations[parseInt(e.target.dataset.index)].tempo = e.target.value;
      });
    });
    container.querySelectorAll('.combo-desc-input').forEach(input => {
      input.addEventListener('change', (e) => {
        codes.attackCombinations[parseInt(e.target.dataset.index)].description = e.target.value;
      });
    });
    container.querySelectorAll('.remove-combo-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        codes.attackCombinations.splice(parseInt(btn.dataset.index), 1);
        renderSettingsScreen(container);
      });
    });
    document.getElementById('add-combo-btn').addEventListener('click', () => {
      codes.attackCombinations.push({ code: 'XX', label: 'New Combination', tempo: 'Q', description: '' });
      renderSettingsScreen(container);
    });

    // Serve type inputs
    container.querySelectorAll('.stype-code-input').forEach(input => {
      input.addEventListener('change', (e) => {
        codes.serveTypes[parseInt(e.target.dataset.index)].code = e.target.value.toUpperCase();
      });
    });
    container.querySelectorAll('.stype-label-input').forEach(input => {
      input.addEventListener('change', (e) => {
        codes.serveTypes[parseInt(e.target.dataset.index)].label = e.target.value;
      });
    });
    container.querySelectorAll('.remove-stype-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        codes.serveTypes.splice(parseInt(btn.dataset.index), 1);
        renderSettingsScreen(container);
      });
    });
    document.getElementById('add-stype-btn').addEventListener('click', () => {
      codes.serveTypes.push({ code: 'X', label: 'New Serve Type' });
      renderSettingsScreen(container);
    });

    // Save / Reset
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
    // Load saved code settings
    const settingsResult = await apiCall('load_code_settings');
    if (settingsResult.success && settingsResult.settings) {
      state.codeSettings = settingsResult.settings;
      parser.updateSettings(state.codeSettings);
    }

    // Set up navigation
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.screen));
    });

    document.getElementById('nav-home').addEventListener('click', () => navigateTo('home'));

    // Start on home screen
    navigateTo('home');
  }

  // Wait for pywebview API or just start
  if (window.pywebview) {
    init();
  } else {
    window.addEventListener('pywebviewready', init);
    // Fallback: if pywebview never loads (running in browser), init after short delay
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
