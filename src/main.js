import './style.css';
import data from './data/cards.json';
import {
  createGame, startChoosing, playRound, continueAfterReveal,
  getCurrentPlayer, formatValue, getTieContenders,
} from './game/rules.js';
import { chooseAIPlay } from './game/ai.js';

const app = document.getElementById('app');
const STORAGE_KEY = 'garagem-br-state-v5';
const THEME_KEY = 'garagem-br-theme';

let theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';

function themeLabel() {
  return theme === 'dark' ? '☀️ Claro' : '🌙 Escuro';
}

function themeButton() {
  return `<button type="button" class="btn ghost small theme-btn" data-theme-toggle aria-label="Alternar tema">${themeLabel()}</button>`;
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-theme-toggle]');
  if (!btn) return;
  theme = theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, theme); } catch (err) { /* storage disabled */ }
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#10151f' : '#c4512a');
  document.querySelectorAll('[data-theme-toggle]').forEach((b) => { b.textContent = themeLabel(); });
});

function attrIcon(key, extraClass = '') {
  const paths = {
    potencia: '<path d="M13 2.5L4.8 13.5H11L10 21.5L19.2 10.5H13L13 2.5Z"/>',
    vmax: '<path d="M4.2 16.5a8.2 8.2 0 1 1 15.6 0"/><path d="M2.5 16.5h19"/><path d="M12 16.5l4.8-5.6"/><circle cx="12" cy="16.5" r="1.2"/>',
    zeroa100: '<circle cx="12" cy="13.8" r="7.2"/><path d="M12 10v3.8l2.4 1.4"/><path d="M9.5 2.5h5"/><path d="M12 2.5v4.1"/><path d="M18.2 7.2l1.5-1.5"/>',
    consumo: '<path d="M3.5 21h11.5"/><path d="M5.5 21V5a1.5 1.5 0 0 1 1.5-1.5h4.8A1.5 1.5 0 0 1 13.3 5v16"/><path d="M7.2 6.8h4.4v3.8H7.2z"/><path d="M13.3 9.5h2.2a1.8 1.8 0 0 1 1.8 1.8v4.6a1.5 1.5 0 0 0 3 0V9.8l-2.3-3"/>',
    peso: '<path d="M9 8.5V6.4a3 3 0 0 1 6 0v2.1"/><path d="M12 8.5c-4.4 0-6.8 2.8-6.8 6.2S7.6 21 12 21s6.8-2.9 6.8-6.3S16.4 8.5 12 8.5Z"/><path d="M9.5 8.5h5"/>',
  };
  const body = paths[key] || '<path d="M12 3.2l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9L12 3.2Z"/>';
  return `<svg ${extraClass ? `class="${extraClass}" ` : ''}viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="20" height="20" aria-hidden="true">${body}</svg>`;
}

function robotIcon(size = 14) {
  return `<svg class="robot-svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 3v4"/><circle cx="12" cy="3" r="1"/><circle cx="9" cy="13" r="0.6" fill="currentColor"/><circle cx="15" cy="13" r="0.6" fill="currentColor"/><path d="M2 11v4M22 11v4"/></svg>`;
}

/** @type {any} */
let state = null;
let playerNameInputs = ['Você', 'Beto', 'Cida', 'Duda'];
let playerCount = 4;
let aiFlags = [false, true, true, true];
let nitroMode = false;
let selectedAttr = null;
let pendingNitro = false;
let showHelp = false;
let aiThinking = false;
let aiTimer = null;

function esc(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function attrByKey(key) {
  return data.attributes.find((a) => a.key === key);
}

function saveState() {
  if (!state) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch (e) { /* storage disabled */ }
}

function clearSavedState() {
  try { localStorage.removeItem(STORAGE_KEY); }
  catch (e) { /* storage disabled */ }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.players) || !s.players.length) return null;
    if (!['privacy', 'choose', 'reveal', 'gameover'].includes(s.phase)) return null;
    return s;
  } catch (e) { return null; }
}

function clearAITimer() {
  if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
  aiThinking = false;
}

function scheduleAIRound() {
  clearAITimer();
  aiThinking = true;
  render();
  aiTimer = setTimeout(() => {
    aiThinking = false;
    aiTimer = null;
    if (!state || state.phase !== 'choose' || showHelp) { render(); return; }
    const cur = getCurrentPlayer(state);
    if (!cur || !cur.isAI) { proceedTurn(); return; }
    try {
      const choice = chooseAIPlay(state, data.attributes, data.cards, Math.random);
      playRound(state, choice.key, data.attributes, getTieContenders(state), choice.nitro);
    } catch (err) { alert(err.message); }
    selectedAttr = null;
    pendingNitro = false;
    render();
  }, 1050);
}

function proceedTurn() {
  if (!state || state.phase === 'gameover') return render();
  const cur = getCurrentPlayer(state);
  if (!cur) return render();
  if (cur.isAI) {
    startChoosing(state);
    scheduleAIRound();
  } else {
    const humanCount = state.players.filter((p) => !p.isAI).length;
    if (humanCount > 1) {
      state.phase = 'privacy';
      render();
    } else {
      startChoosing(state);
      selectedAttr = null;
      pendingNitro = false;
      render();
    }
  }
}

function resumeGame() {
  if (!state) return render();
  const cur = state.phase !== 'gameover' ? getCurrentPlayer(state) : null;
  if (cur && cur.isAI && (state.phase === 'choose' || state.phase === 'privacy')) {
    if (state.phase === 'privacy') startChoosing(state);
    scheduleAIRound();
  } else {
    render();
  }
}

function render() {
  saveState();
  if (showHelp) return renderHelpOverlay();
  if (!state) return renderSetup();
  if (aiThinking && state.phase === 'choose') return renderAIThinking();
  if (state.phase === 'privacy') return renderPrivacy();
  if (state.phase === 'choose') return renderChoose();
  if (state.phase === 'reveal') return renderReveal();
  if (state.phase === 'gameover') return renderGameOver();
}

function rulesList() {
  return `
    <ul>
      <li>Cada jogador vê só a <strong>carta do topo</strong> do seu monte.</li>
      <li>Na sua vez, escolha um atributo. Vence quem tiver o melhor valor (▲ maior / ▼ menor).</li>
      <li>Quem vence leva as cartas da rodada para o fundo do monte e escolhe o próximo atributo.</li>
      <li><strong>TRUNFO</strong>: vence cartas B, C e D automaticamente. Perde apenas para cartas com letra <strong>A</strong>.</li>
      <li>Empate: cartas vão para o monte de disputa e só os empatados desempatam com outro atributo. Se um empatado ficar sem cartas, reutiliza a última que jogou.</li>
      <li><strong>Modo Nitro</strong> (opcional): 1x por jogador na partida, inverte ▲/▼ do atributo escolhido só naquela rodada.</li>
      <li><strong>IA</strong>: o Jogador 1 é você; os demais assentos começam como IA 🤖 e podem ser trocados para Humano na montagem da mesa. As IAs jogam sozinhas e você acompanha a revelação de cada rodada.</li>
      <li>Vence quem ficar com todas as 32 cartas.</li>
    </ul>
  `;
}

function photoCreditsBlock() {
  return `
    <details class="rules-box credits-box">
      <summary>Créditos das fotos</summary>
      <p class="photo-credits-intro">Fotos do Wikimedia Commons, usadas sob licenças livres (recortadas e redimensionadas). Clique no nome do carro para ver o arquivo original e a licença.</p>
      <ul class="photo-credits-list">
        ${data.cards.map((c) => `<li><strong>${esc(c.id)}</strong> <a href="${esc(c.photoUrl)}" target="_blank" rel="noopener noreferrer">${esc(c.name)}</a> — ${esc(c.photoCredit)}</li>`).join('')}
      </ul>
    </details>
  `;
}

function renderHelpOverlay() {
  app.innerHTML = `
    <div class="shell">
      <div class="help-topbar">${themeButton()}</div>
      <section class="panel gameover-panel">
        <p class="eyebrow">Garagem BR</p>
        <h2 class="winner-title">Como jogar</h2>
        <div class="rules-inline">${rulesList()}</div>
        ${photoCreditsBlock()}
        <div class="setup-actions"><button class="btn primary" id="closeHelp">Fechar</button></div>
      </section>
    </div>
  `;
  document.getElementById('closeHelp').addEventListener('click', () => { showHelp = false; resumeGame(); });
}

function heroArt() {
  return `
    <div class="hero-art" aria-hidden="true">
      <svg class="hero-art-svg" viewBox="0 0 880 214" role="presentation">
        <defs>
          <pattern id="gb-checker" width="24" height="12" patternUnits="userSpaceOnUse">
            <rect width="12" height="6" fill="var(--ink)"/>
            <rect x="12" y="6" width="12" height="6" fill="var(--ink)"/>
          </pattern>
          <linearGradient id="gb-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--gold)" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.08"/>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="880" height="178" rx="14" fill="var(--hero-band-bg)"/>
        <circle cx="446" cy="102" r="76" fill="url(#gb-sky)"/>
        <circle cx="446" cy="102" r="88" fill="none" stroke="var(--gold)" stroke-opacity="0.3" stroke-width="1.5" stroke-dasharray="4 6"/>
        <g stroke="var(--accent)" stroke-linecap="round" opacity="0.42">
          <line x1="72" y1="92" x2="186" y2="92" stroke-width="4"/>
          <line x1="104" y1="108" x2="196" y2="108" stroke-width="3"/>
          <line x1="86" y1="124" x2="178" y2="124" stroke-width="4"/>
        </g>
        <g stroke="var(--accent-2)" stroke-linecap="round" opacity="0.35">
          <line x1="686" y1="100" x2="804" y2="100" stroke-width="4"/>
          <line x1="700" y1="116" x2="770" y2="116" stroke-width="3"/>
        </g>
        <ellipse cx="440" cy="171" rx="238" ry="8" fill="var(--ink)" opacity="0.13"/>
        <!-- Classic 80s coupe body -->
        <path d="M214 148 L218 126 Q221 114 236 112 L310 106 L362 76 Q371 70 384 70 L484 70 Q498 70 508 77 L556 106 L634 112 Q650 113 654 125 L660 146 Q661 152 652 152 L612 152 A38 38 0 0 0 536 152 L338 152 A38 38 0 0 0 262 152 L224 152 Q213 152 214 148 Z" fill="var(--accent)"/>
        <path d="M226 118 L312 112 L560 112 L648 118" fill="none" stroke="var(--paper)" stroke-opacity="0.55" stroke-width="2.5"/>
        <path d="M320 102 L364 80 Q369 77 376 77 L415 77 L415 102 Z" fill="var(--car-glass)"/>
        <path d="M425 77 L480 77 Q488 77 494 82 L531 102 L425 102 Z" fill="var(--car-glass)"/>
        <line x1="420" y1="108" x2="420" y2="150" stroke="var(--ink)" stroke-opacity="0.28" stroke-width="2"/>
        <rect x="438" y="114" width="14" height="4" rx="2" fill="var(--paper)" opacity="0.85"/>
        <rect x="452" y="88" width="54" height="4" fill="var(--gold)" opacity="0.9"/>
        <rect x="450" y="96" width="54" height="3" fill="var(--paper)" opacity="0.7"/>
        <!-- Lights & bumpers -->
        <rect x="219" y="117" width="9" height="13" rx="2" fill="var(--danger)"/>
        <circle cx="644" cy="121" r="6.5" fill="var(--paper)" stroke="var(--ink)" stroke-opacity="0.3" stroke-width="1.5"/>
        <rect x="625" y="117" width="7" height="8" rx="1.5" fill="var(--gold)"/>
        <path d="M205 145h28" stroke="var(--ink)" stroke-width="8" stroke-linecap="round"/>
        <path d="M640 147h30" stroke="var(--ink)" stroke-width="8" stroke-linecap="round"/>
        <!-- Wheels -->
        <g>
          <circle cx="300" cy="150" r="28" fill="var(--ink)"/>
          <circle cx="300" cy="150" r="18" fill="var(--paper)"/>
          <circle cx="300" cy="150" r="12" fill="var(--accent-2)"/>
          <circle cx="300" cy="150" r="4" fill="var(--gold)"/>
          <circle cx="574" cy="150" r="28" fill="var(--ink)"/>
          <circle cx="574" cy="150" r="18" fill="var(--paper)"/>
          <circle cx="574" cy="150" r="12" fill="var(--accent-2)"/>
          <circle cx="574" cy="150" r="4" fill="var(--gold)"/>
        </g>
        <rect x="0" y="188" width="880" height="4" fill="var(--accent)"/>
        <rect x="0" y="194" width="880" height="12" fill="url(#gb-checker)"/>
      </svg>
    </div>
  `;
}

function renderSetup() {
  const saved = loadState();
  app.innerHTML = `
    <div class="shell">
      <div class="setup-topbar">${themeButton()}</div>
      <header class="hero">
        <p class="eyebrow">Jogo de cartas familiar • 1970–1990</p>
        <h1><span class="hero-top">GARAGEM BR</span><span class="hero-sub">Duelo de Clássicos</span></h1>
        ${heroArt()}
        <p class="lede">Escolha um atributo, compare os carros e fique com todas as cartas. Inspirado no clima do Super Trunfo, com nome e regras próprias.</p>
      </header>

      ${saved ? `
        <div class="continue-bar">
          <span>Partida salva: ${esc(saved.players.map((p) => p.name).join(' × '))} • rodada ${saved.round}</span>
          <button class="btn primary small" id="continueBtn">Continuar partida</button>
        </div>
      ` : ''}

      <section class="panel setup-panel">
        <div class="panel-head">
          <h2>Montar mesa</h2>
          <p>Jogador 1 (você) contra as IAs 🤖 — ou toque em IA/Humano para alternar os demais assentos.</p>
        </div>

        <div class="player-count">
          <span class="label">Número de jogadores</span>
          <div class="segmented">
            ${[2, 3, 4].map((n) => `<button class="seg ${playerCount === n ? 'active' : ''}" data-count="${n}">${n}</button>`).join('')}
          </div>
        </div>

        <div class="names-grid">
          ${Array.from({ length: playerCount }).map((_, i) => `
            <div class="field ${i === 0 ? 'you' : ''}">
              <div class="field-head">
                <span class="seat-label"><span class="seat-num">${i + 1}</span>${i === 0 ? 'Jogador 1 (você)' : `Jogador ${i + 1}`}</span>
                ${i === 0
                  ? '<span class="role-badge human">👤 Humano</span>'
                  : `<button type="button" class="role-badge ${aiFlags[i] ? 'ai' : 'human'}" data-aitoggle="${i}">${aiFlags[i] ? `${robotIcon(13)} IA` : '👤 Humano'}</button>`}
              </div>
              <input type="text" maxlength="18" data-name="${i}" value="${esc(playerNameInputs[i] || '')}" placeholder="Nome do jogador ${i + 1}" />
            </div>
          `).join('')}
        </div>

        <label class="toggle-row">
          <input type="checkbox" id="nitroToggle" ${nitroMode ? 'checked' : ''} />
          <span><strong>Modo Nitro</strong> — cada jogador pode inverter ▲/▼ uma vez por partida</span>
        </label>

        <div class="setup-actions">
          <button id="startBtn" class="btn primary">Embaralhar e jogar</button>
          <button id="helpBtn" class="btn ghost">Como jogar</button>
        </div>

        <details class="rules-box">
          <summary>Regras completas</summary>
          ${rulesList()}
        </details>
        ${photoCreditsBlock()}
      </section>
      <footer class="footer-note">32 carros brasileiros (1970–1990) • valores de referência por versão • jogo independente, sem vínculo com marcas de terceiros</footer>
    </div>
  `;

  app.querySelectorAll('[data-count]').forEach((btn) => {
    btn.addEventListener('click', () => { playerCount = Number(btn.getAttribute('data-count')); render(); });
  });
  app.querySelectorAll('[data-aitoggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-aitoggle'));
      aiFlags[idx] = !aiFlags[idx];
      render();
    });
  });
  app.querySelectorAll('[data-name]').forEach((inp) => {
    inp.addEventListener('input', (e) => { playerNameInputs[Number(inp.getAttribute('data-name'))] = e.target.value; });
  });
  document.getElementById('nitroToggle').addEventListener('change', (e) => { nitroMode = e.target.checked; });
  document.getElementById('helpBtn').addEventListener('click', () => { showHelp = true; render(); });
  const cont = document.getElementById('continueBtn');
  if (cont) cont.addEventListener('click', () => {
    state = saved;
    selectedAttr = null;
    pendingNitro = false;
    resumeGame();
  });
  document.getElementById('startBtn').addEventListener('click', () => {
    const names = playerNameInputs.slice(0, playerCount).map((n, i) => n.trim() || (i === 0 ? 'Você' : `IA ${i}`));
    const flags = aiFlags.slice(0, playerCount);
    flags[0] = false;
    try {
      state = createGame(names, data.cards, Math.random, { nitro: nitroMode, aiFlags: flags });
      selectedAttr = null;
      pendingNitro = false;
      proceedTurn();
    } catch (err) { alert(err.message); }
  });
}

function topbar() {
  return `
    <div class="topbar">
      <div class="topbar-left">
        <button class="btn ghost small" id="backHome">← Início</button>
        <button class="btn ghost small" id="helpBtn">? Regras</button>
      </div>
      <div class="topbar-right">
        <div class="round-badge">Rodada ${state.round}</div>
        ${themeButton()}
      </div>
    </div>
  `;
}

function bindTopbar() {
  document.getElementById('backHome').addEventListener('click', () => {
    if (confirm('Voltar ao início? A partida atual fica salva para continuar depois.')) {
      clearAITimer();
      saveState();
      state = null;
      render();
    }
  });
  document.getElementById('helpBtn').addEventListener('click', () => { clearAITimer(); showHelp = true; render(); });
}

function renderTurnStatus() {
  if (state.phase === 'gameover') return '';
  const cur = getCurrentPlayer(state);
  const totalRounds = `Rodada ${state.round}`;
  let main = '';
  if (state.phase === 'choose' && cur) {
    main = cur.isAI
      ? `${robotIcon(16)} <span><strong>${esc(cur.name)}</strong> está escolhendo...</span>`
      : `<span class="turn-pulse-dot"></span><span>Sua vez — escolha um atributo</span>`;
  } else if (state.phase === 'reveal' && state.lastResult) {
    const r = state.lastResult;
    const winEntry = r.entries.find((e) => e.winner);
    main = winEntry
      ? `<span>Última rodada: <strong>${esc(winEntry.playerName)}</strong> venceu com ${esc(winEntry.card.name)}</span>`
      : `<span>Empate na última rodada — monte de disputa acumulado</span>`;
  } else if (state.phase === 'privacy' && cur) {
    main = `<span>Vez de <strong>${esc(cur.name)}</strong> na mesa</span>`;
  }
  return `
    <div class="turn-status">
      <div class="turn-status-main"><span class="turn-text">${main}</span></div>
      <span class="turn-status-round">${totalRounds}</span>
    </div>
  `;
}

function renderScoreboard() {
  return `
    ${renderTurnStatus()}
    <div class="scoreboard">
      ${state.players.map((p, idx) => {
        const isTurn = idx === state.currentPlayerIndex && state.phase === 'choose';
        const isRoundWinner = state.phase === 'reveal' && state.lastResult && state.lastResult.winnerPlayerId === p.id;
        const active = isTurn || isRoundWinner;
        const out = p.pile.length === 0;
        const pct = (p.pile.length / 32) * 100;
        return `
          <div class="score ${active ? 'active' : ''} ${out ? 'out' : ''}">
            ${isTurn ? '<span class="turn-pill">NA VEZ</span>' : ''}
            ${isRoundWinner ? '<span class="turn-pill win-pill">VENCEU</span>' : ''}
            <div class="score-top">
              <span class="score-name">${p.isAI ? `<span class="score-ai-ico">${robotIcon(14)}</span>` : ''}${esc(p.name)}</span>
              <span class="score-count">${p.pile.length}</span>
            </div>
            <div class="score-bar"><div class="score-fill" style="width:${pct}%"></div></div>
            ${state.nitroMode ? `<div class="nitro-tag ${p.nitroAvailable ? '' : 'used'}">${p.nitroAvailable ? '⚡ Nitro' : 'Nitro usado'}</div>` : ''}
          </div>
        `;
      }).join('')}
    </div>
    ${state.pile.length > 0 ? `<div class="pile-badge"><span class="pile-stack" aria-hidden="true"></span>Monte de disputa: <strong>${state.pile.length} carta(s)</strong></div>` : ''}
  `;
}

function cardBackArt() {
  return `
    <div class="card-back" aria-hidden="true">
      <div class="card-back-frame">
        <div class="card-back-star">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12 2.6l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17l-5.6 2.8 1.1-6.2L3 9.2l6.2-.9L12 2.6z"/></svg>
        </div>
        <div class="card-back-mono">GB</div>
        <div class="card-back-rule"></div>
        <div class="card-back-brand">GARAGEM BR</div>
      </div>
    </div>
  `;
}

function renderPrivacy() {
  const current = getCurrentPlayer(state);
  const tieIds = getTieContenders(state);
  const tieNote = tieIds ? `<p class="tie-note">Desempate entre: <strong>${tieIds.map((id) => esc(state.players.find((p) => p.id === id)?.name || '')).join(' × ')}</strong></p>` : '';
  app.innerHTML = `
    <div class="shell game-shell">
      ${topbar()}
      ${renderScoreboard()}
      <section class="panel privacy-panel">
        <p class="eyebrow">Passe o dispositivo para</p>
        ${cardBackArt()}
        <h2 class="big-name">${esc(current.name)}</h2>
        <p class="privacy-deliver">Entregue o aparelho para <strong>${esc(current.name)}</strong></p>
        ${tieNote}
        <p class="lede">Só ${esc(current.name)} deve ver a próxima carta.</p>
        <button class="btn primary big" id="revealMyCard">Ver minha carta</button>
      </section>
    </div>
  `;
  bindTopbar();
  document.getElementById('revealMyCard').addEventListener('click', () => {
    startChoosing(state);
    selectedAttr = null;
    pendingNitro = false;
    render();
  });
}

function renderCard(card, opts = {}) {
  const { highlightKey = null, showValues = true, compact = false, winner = false, dim = false, inverted = false } = opts;
  return `
    <div class="car-card ${compact ? 'compact' : ''} ${winner ? 'winner' : ''} ${dim ? 'dim' : ''} ${card.isTrunfo ? 'trunfo' : ''}">
      <div class="car-card-top">
        <span class="car-id">${esc(card.id)}</span>
        <span class="car-top-badges">
          ${card.isTrunfo ? '<span class="trunfo-badge">TRUNFO</span>' : ''}
          <span class="car-year">${card.year}</span>
        </span>
      </div>
      <div class="car-visual">
        <div class="car-photo">
          ${card.image ? `<img src="${esc(import.meta.env.BASE_URL + card.image)}" alt="${esc(card.name)}" loading="lazy" onerror="this.parentElement.classList.add('failed')" />` : ''}
          <div class="car-emoji-fallback">${card.emoji}</div>
        </div>
        <div class="car-nameplate">
          <div class="car-name">${esc(card.name)}</div>
          <div class="car-version">${esc(card.version)} • ${card.year}</div>
        </div>
      </div>
      <div class="attrs">
        ${data.attributes.map((a) => {
          const val = card.values[a.key];
          const hl = highlightKey === a.key;
          const dir = hl && inverted ? (a.direction === 'high' ? 'low' : 'high') : a.direction;
          return `
            <div class="attr-row ${hl ? 'hl' : ''} ${hl && inverted ? 'inverted' : ''}">
              <span class="attr-icon">${attrIcon(a.key)}</span>
              <span class="attr-label">${esc(a.label)}</span>
              <span class="attr-dir ${dir}">${dir === 'high' ? '▲' : '▼'}</span>
              <span class="attr-val">${showValues ? esc(formatValue(val, a)) : '—'}</span>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderAIThinking() {
  const cur = getCurrentPlayer(state);
  app.innerHTML = `
    <div class="shell game-shell">
      ${topbar()}
      ${renderScoreboard()}
      <section class="panel privacy-panel ai-thinking-panel">
        <div class="ai-robot">${robotIcon(64)}</div>
        <h2 class="big-name">${esc(cur.name)}</h2>
        <p class="lede">A IA está pensando na jogada e escolhendo o atributo...</p>
        <div class="loading-dots"><span></span><span></span><span></span></div>
      </section>
    </div>
  `;
  bindTopbar();
}

function attrStrengthPct(card, a) {
  const my = Number(card.values[a.key]);
  let score = 0;
  for (const c of data.cards) {
    const v = Number(c.values[a.key]);
    if (v === my) score += 0.5;
    else if (a.direction === 'high' ? my > v : my < v) score += 1;
  }
  return Math.max(0, Math.min(100, Math.round((score / data.cards.length) * 100)));
}

function renderChoose() {
  const current = getCurrentPlayer(state);
  const card = current.pile[0];
  const tieIds = getTieContenders(state);
  const tieNote = tieIds ? `<div class="banner warn">Desempate! Só ${tieIds.map((id) => esc(state.players.find((p) => p.id === id)?.name || '')).join(' × ')} disputam esta rodada. Escolha outro atributo.</div>` : '';
  const canNitro = state.nitroMode && current.nitroAvailable;
  const chosenAttr = selectedAttr ? attrByKey(selectedAttr) : null;
  const effectiveDir = chosenAttr ? (pendingNitro ? (chosenAttr.direction === 'high' ? 'low' : 'high') : chosenAttr.direction) : null;
  const confirmLabel = !chosenAttr
    ? 'Comparar cartas'
    : pendingNitro
      ? `Comparar: ${effectiveDir === 'high' ? '▲ maior' : '▼ menor'} valor vence`
      : `Comparar em ${chosenAttr.label} — ${effectiveDir === 'high' ? '▲ maior' : '▼ menor'} vence`;

  app.innerHTML = `
    <div class="shell game-shell">
      ${topbar()}
      ${renderScoreboard()}
      ${tieNote}
      <section class="choose-layout">
        <div class="choose-card-col">
          <p class="eyebrow">Carta de ${esc(current.name)}</p>
          ${renderCard(card, { highlightKey: selectedAttr, showValues: true, inverted: pendingNitro })}
          <p class="card-count-note">Você tem <strong>${current.pile.length}</strong> carta(s) no monte.</p>
          <details class="card-source-details">
            <summary>Fontes e créditos da carta</summary>
            <div class="card-source-body">
              ${card.source ? `<p class="source-note">Ficha: ${esc(card.source)}</p>` : ''}
              ${card.photoCredit ? `<p class="source-note">Foto: ${esc(card.photoCredit)} • Wikimedia Commons</p>` : ''}
            </div>
          </details>
        </div>
        <div class="choose-action-col">
          <div class="panel choose-panel">
            <div class="panel-head">
              <h2>Escolha o atributo</h2>
              <p>▲ maior vence • ▼ menor vence <span class="strength-hint">• barrinha = força no baralho</span></p>
            </div>
            <div class="attr-buttons">
              ${data.attributes.map((a) => {
                const dir = selectedAttr === a.key && pendingNitro ? (a.direction === 'high' ? 'low' : 'high') : a.direction;
                const strength = attrStrengthPct(card, a);
                return `
                  <button type="button" class="attr-btn ${selectedAttr === a.key ? 'selected' : ''}" data-attr="${a.key}">
                    <span class="attr-btn-icon">${attrIcon(a.key)}</span>
                    <span class="attr-btn-main">
                      <span class="attr-btn-label">${esc(a.label)}</span>
                      <span class="attr-strength" aria-hidden="true" title="Força no baralho: ${strength}%"><span class="attr-strength-fill" style="width:${strength}%"></span></span>
                      <span class="attr-btn-value">${esc(formatValue(card.values[a.key], a))}</span>
                    </span>
                    <span class="attr-btn-dir ${dir}">${dir === 'high' ? '▲ maior' : '▼ menor'}</span>
                  </button>
                `;
              }).join('')}
            </div>
            ${canNitro ? `
              <label class="nitro-choice ${pendingNitro ? 'on' : ''}">
                <input type="checkbox" id="nitroToggleRound" ${pendingNitro ? 'checked' : ''} />
                <span><strong>⚡ Usar Nitro</strong> — inverte a direção do atributo nesta rodada (1x na partida)</span>
              </label>
            ` : ''}
            <button id="confirmAttr" class="btn primary big confirm-btn" ${!selectedAttr ? 'disabled' : ''}>
              ${confirmLabel}
            </button>
          </div>
        </div>
      </section>
    </div>
  `;

  bindTopbar();
  app.querySelectorAll('[data-attr]').forEach((btn) => {
    btn.addEventListener('click', () => { selectedAttr = btn.getAttribute('data-attr'); render(); });
  });
  const nitroChk = document.getElementById('nitroToggleRound');
  if (nitroChk) nitroChk.addEventListener('change', (e) => { pendingNitro = e.target.checked; render(); });
  document.getElementById('confirmAttr').addEventListener('click', () => {
    if (!selectedAttr) return;
    const tieIdsNow = getTieContenders(state);
    try {
      playRound(state, selectedAttr, data.attributes, tieIdsNow, pendingNitro);
      selectedAttr = null;
      pendingNitro = false;
      render();
    } catch (err) { alert(err.message); }
  });
}

function renderReveal() {
  const r = state.lastResult;
  if (!r) { state.phase = 'privacy'; return render(); }
  const baseAttr = attrByKey(r.attributeKey);
  const attr = { ...baseAttr, direction: r.inverted ? (baseAttr.direction === 'high' ? 'low' : 'high') : baseAttr.direction };
  const winner = r.entries.find((e) => e.winner);
  const isGameOver = state.phase === 'gameover';
  const tieIds = r.tie ? r.tiePlayerIds : null;
  const tieNames = tieIds ? tieIds.map((id) => state.players.find((p) => p.id === id)?.name || '').filter(Boolean) : [];

  const better = (v, ref) => (attr.direction === 'high' ? Number(v) > Number(ref) : Number(v) < Number(ref));
  const nonElimVals = r.entries.filter((e) => !e.eliminated).map((e) => Number(e.value));
  const scaleVals = nonElimVals.length ? nonElimVals : r.entries.map((e) => Number(e.value));
  const minV = Math.min(...scaleVals);
  const maxV = Math.max(...scaleVals);
  const specialTrunfoWin = r.trunfoPlayed && !r.trunfoBlocked;
  const nonTrunfoPool = r.entries.filter((e) => !e.card.isTrunfo);

  app.innerHTML = `
    <div class="shell game-shell">
      ${topbar()}
      ${renderScoreboard()}

      <section class="reveal-panel">
        <div class="reveal-head">
          <p class="eyebrow">Atributo disputado</p>
          <div class="reveal-attr-bar">
            <h2 class="reveal-attr">${attrIcon(attr.key, 'attr-hero-icon')} <span>${esc(attr.label)}</span> <span class="dir-pill ${attr.direction}">${attr.direction === 'high' ? '▲ maior vence' : '▼ menor vence'}</span></h2>
          </div>
          ${r.inverted ? '<div class="banner nitro-banner">⚡ Nitro ativado — direção invertida!</div>' : ''}
          ${r.trunfoPlayed ? `<div class="banner trunfo-banner">${r.trunfoBlocked ? '🛡️ Trunfo bloqueado por carta A! Disputa entre as cartas A.' : '⭐ SUPER TRUNFO na mesa!'}</div>` : ''}
          <div class="result-banner ${winner ? 'win' : ''} ${r.tie ? 'tie' : ''}">
            ${winner
              ? `🏆 <strong>${winner.playerName && state.players.find((p) => p.id === winner.playerId)?.isAI ? '🤖 ' : ''}${esc(winner.playerName)}</strong> venceu a rodada com <strong>${esc(winner.card.name)}</strong> (${esc(formatValue(winner.value, attr))})`
              : `🤝 Empate! ${esc(tieNames.join(' × '))} vão desempatar. As ${r.entries.length} cartas ficaram no monte de disputa.`}
          </div>
          <div class="reveal-actions">
            ${isGameOver
              ? `<button class="btn primary big" id="toGameOver">Ver resultado final</button>`
              : `<button class="btn primary big" id="nextRound">${r.tie ? 'Fazer desempate' : 'Próxima rodada'}</button>`}
            <button type="button" class="btn ghost focus-btn" id="toggleFocusAttr" aria-pressed="false">Focar no atributo</button>
          </div>
        </div>

        <div class="reveal-cards">
          ${r.entries.map((e, idx) => {
            const isTrunfoWinnerSpecial = specialTrunfoWin && e.card.isTrunfo;
            const isBlocked = (r.trunfoBlocked && e.card.letter !== 'A') || (specialTrunfoWin && !e.card.isTrunfo);
            const eligiblePool = r.trunfoBlocked ? r.entries.filter((o) => o.card.letter === 'A') : r.entries;
            const pool = specialTrunfoWin ? (isTrunfoWinnerSpecial ? r.entries : nonTrunfoPool) : eligiblePool;
            const ordinal = isTrunfoWinnerSpecial ? 1 : (1 + pool.filter((o) => better(o.value, e.value)).length);
            const showOrdinal = !(r.trunfoBlocked && isBlocked);
            const barPct = maxV === minV ? 100 : Math.max(12, Math.round(12 + ((Number(e.value) - minV) / (maxV - minV)) * 88));
            const reasonText = e.reason || (isBlocked ? (r.trunfoBlocked ? 'Trunfo bloqueado' : 'Bloqueada pelo TRUNFO') : '');
            return `
              <div class="reveal-entry" style="--i:${idx}">
                <div class="reveal-owner ${e.winner ? 'winner' : ''}">
                  <span class="owner-name">${state.players.find((p) => p.id === e.playerId)?.isAI ? `<span class="score-ai-ico">${robotIcon(14)}</span>` : ''}${esc(e.playerName)}</span>
                  ${e.winner ? '<span class="owner-badge">Venceu</span>' : ''}
                  ${r.tie && Array.isArray(r.tiePlayerIds) && r.tiePlayerIds.includes(e.playerId) ? '<span class="owner-badge tie-badge">Empatado</span>' : ''}
                  ${!e.winner && reasonText ? `<span class="owner-reason">${esc(reasonText)}</span>` : ''}
                  ${e.reused ? '<span class="owner-reason">carta reutilizada</span>' : ''}
                </div>
                <div class="compare-rank ${isBlocked ? 'blocked' : ''}">
                  <span class="compare-pos" title="Posição ordinal no atributo">${showOrdinal ? `${ordinal}º` : '—'}</span>
                  <span class="compare-bar" aria-hidden="true"><span class="compare-bar-fill" style="width:${barPct}%"></span></span>
                  ${isTrunfoWinnerSpecial ? '<span class="compare-tag">Regra TRUNFO</span>' : ''}
                </div>
                ${renderCard(e.card, { highlightKey: r.attributeKey, showValues: true, compact: true, winner: e.winner, dim: !e.winner && !r.tie, inverted: r.inverted })}
                <button type="button" class="expand-card-btn">Ver todos</button>
              </div>
            `;
          }).join('')}
        </div>


      </section>
    </div>
  `;

  bindTopbar();
  const focusBtn = document.getElementById('toggleFocusAttr');
  if (focusBtn) focusBtn.addEventListener('click', () => {
    const wrap = app.querySelector('.reveal-cards');
    if (!wrap) return;
    const on = wrap.classList.toggle('focus-mode');
    focusBtn.textContent = on ? 'Mostrar todos' : 'Focar no atributo';
    focusBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  app.querySelectorAll('.expand-card-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const entry = btn.closest('.reveal-entry');
      if (!entry) return;
      const expanded = entry.classList.toggle('expanded');
      btn.textContent = expanded ? 'Ocultar' : 'Ver todos';
    });
  });
  const next = document.getElementById('nextRound');
  if (next) next.addEventListener('click', () => { continueAfterReveal(state); proceedTurn(); });
  const end = document.getElementById('toGameOver');
  if (end) end.addEventListener('click', () => { state.phase = 'gameover'; render(); });
}

function renderGameOver() {
  const winner = state.players.find((p) => p.id === state.winnerId);
  const ranking = [...state.players].sort((a, b) => b.pile.length - a.pile.length);
  const confettiColors = ['var(--accent)', 'var(--gold)', 'var(--accent-2)', '#e76f51'];
  const confetti = Array.from({ length: 24 }).map((_, i) => `<i style="--x:${(i * 41) % 98}%;--d:-${(i * 0.37).toFixed(2)}s;--r:${(i * 37) % 360}deg;--c:${confettiColors[i % confettiColors.length]}"></i>`).join('');
  app.innerHTML = `
    <div class="shell">
      <div class="help-topbar">${themeButton()}</div>
      <section class="panel gameover-panel">
        <div class="confetti" aria-hidden="true">${confetti}</div>
        <div class="trophy-medal" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="64" height="64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12h24v14a12 12 0 0 1-24 0V12Z" fill="var(--gold)" fill-opacity="0.25"/><path d="M20 16H11v4a8 8 0 0 0 9 8M44 16h9v4a8 8 0 0 1-9 8"/><path d="M32 38v10M22 52h20M26 48h12"/><path d="M32 17l1.8 3.6 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6L32 17Z" fill="var(--gold)"/></svg>
        </div>
        <p class="eyebrow">Fim de jogo</p>
        <h2 class="winner-title">${winner ? esc(winner.name) : 'Empate'} ${winner ? 'venceu!' : ''}</h2>
        <p class="lede">${winner ? `${esc(winner.name)} ficou com todas as ${winner.pile.length} cartas.` : 'A partida terminou sem um vencedor único.'}</p>

        <div class="ranking">
          ${ranking.map((p, i) => `
            <div class="rank-row ${i === 0 ? 'first' : ''}">
              <span class="rank-pos">${i + 1}º</span>
              <span class="rank-name">${esc(p.name)}</span>
              <span class="rank-cards">${p.pile.length} cartas</span>
            </div>
          `).join('')}
        </div>

        <div class="log-box">
          <h3>Últimas jogadas</h3>
          <ul>${state.log.slice(0, 8).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
        </div>

        <div class="setup-actions">
          <button class="btn primary" id="playAgain">Jogar de novo</button>
          <button class="btn ghost" id="backHome">Voltar ao início</button>
        </div>
      </section>
    </div>
  `;
  document.getElementById('playAgain').addEventListener('click', () => {
    const names = state.players.map((p) => p.name);
    const flags = state.players.map((p) => !!p.isAI);
    state = createGame(names, data.cards, Math.random, { nitro: state.nitroMode, aiFlags: flags });
    selectedAttr = null;
    pendingNitro = false;
    proceedTurn();
  });
  document.getElementById('backHome').addEventListener('click', () => { clearSavedState(); state = null; render(); });
}

render();
