// public/script.js - VERSÃO COMPLETA E FUNCIONAL
console.log('✅ script.js carregado');

// Última resposta do robô (usada pelo botão de ouvir / TTS)
let lastReplyText = '';
let lastMood = null;
let isSending = false;

// ============ FUNÇÃO PRINCIPAL DE ENVIAR ============
function chatDisplayName() {
  const el = document.getElementById('identityName');
  const name = el ? String(el.textContent || '').trim() : '';
  return name && name !== '…' ? name : 'Luna';
}

function appendChatMessage(role, text, { typing = false, idle = false } = {}) {
  const log = document.getElementById('chatLog');
  if (!log) return null;

  const wrap = document.createElement('div');
  wrap.className = `chatMessage ${role}${typing ? ' typing' : ''}${idle ? ' idle' : ''}`;

  const author = document.createElement('span');
  author.className = 'chatAuthor';
  author.textContent = role === 'user' ? 'Você' : idle ? `💭 ${chatDisplayName()}` : chatDisplayName();

  const bubble = document.createElement('div');
  bubble.className = 'chatBubble';
  if (typing) {
    for (let i = 0; i < 3; i += 1) {
      const dot = document.createElement('span');
      dot.className = 'dot';
      bubble.appendChild(dot);
    }
  } else {
    bubble.textContent = text || '';
  }

  wrap.append(author, bubble);
  log.appendChild(wrap);
  log.scrollTop = log.scrollHeight;
  return wrap;
}

function removeChatMessage(el) {
  if (el && el.parentNode) el.parentNode.removeChild(el);
}

window.send = async function() {
  console.log('🟡 Botão Enviar clicado!');

  const input = document.getElementById('input');
  const responseEl = document.getElementById('response');

  const message = input.value.trim();
  if (!message) {
    console.log('⚠️ Mensagem vazia');
    return;
  }

  console.log('📤 Enviando:', message);
  isSending = true;
  idleAttempts = 0;
  clearIdleTimer();
  stopSpeaking();
  appendChatMessage('user', message);
  input.value = '';
  const typingEl = appendChatMessage('bot', '', { typing: true });
  if (responseEl) responseEl.textContent = '';

  try {
    const res = await fetch('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message })
    });

    console.log('📥 Status:', res.status);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    console.log('✅ Resposta recebida:', data);

    removeChatMessage(typingEl);
    const reply = data.reply || 'Sem resposta';
    appendChatMessage('bot', reply);
    if (responseEl) responseEl.textContent = reply;

    // Guarda a última resposta e prepara a leitura em voz alta (TTS)
    lastReplyText = reply;
    updateSpeakButton();

    // Atualiza o nome caso o perfil tenha mudado
    if (data.identity && data.identity.name) applyIdentity(data.identity.name);

    // Atualiza status emocional + assuntos da mensagem (substitui, não acumula)
    renderMood(data.mood);
    if (Array.isArray(data.topics)) renderTopics(data.topics);
    renderPersona(data.persona);
    if (data.personality) {
      renderChipList('likes', data.personality.likes);
      renderChipList('dislikes', data.personality.dislikes);
    }
    if (autoAnimationEnabled()) applyAnimation(data.animation, data.animationInfo);
    if (lastReplyText && isAutoSpeakEnabled()) speakText(lastReplyText, lastMood);

  } catch (err) {
    console.error('❌ ERRO:', err);
    removeChatMessage(typingEl);
    const fallback = 'Deu ruim aqui... tenta de novo?';
    appendChatMessage('bot', fallback);
    if (responseEl) responseEl.textContent = fallback;
    lastReplyText = '';
    updateSpeakButton();
  } finally {
    isSending = false;
    if (idleSetupDone) scheduleIdleThought();
  }
};
// ============ CARGA EL ESTADO GUARDADO (front siempre sincronizado) ============
async function loadCurrentState() {
  try {
    const res = await fetch('/api/current-state');
    if (!res.ok) return;
    const data = await res.json();
    const mood = data.mood || data;
    if (mood && mood.happiness !== undefined) {
      renderMood(mood);
      console.log('📊 Estado del servidor:', mood);
    }

    renderPersona(data.persona);
    if (autoAnimationEnabled()) applyAnimation(data.animation, data.animationInfo);

    // Preferências e assuntos que ela já conhece (para o painel não ficar vazio ao abrir)
    const pers = data.personality || {};
    renderChipList('likes', pers.likes);
    renderChipList('dislikes', pers.dislikes);
    renderChipList('traits', traitLabels(pers.traits));
    const known = pers.knownTopics;
    if (Array.isArray(known)) {
      const top = known
        .slice()
        .sort((a, b) => (b.interactions || 0) - (a.interactions || 0))
        .map((t) => t.topic)
        .filter(Boolean)
        .slice(0, 6);
      renderTopics(top);
    }
    if (data.identity && data.identity.name) {
      applyIdentity(data.identity.name);
    }
  } catch (e) {
    console.error('❌ No pude cargar el estado:', e);
  }
}

// ============ IDENTIDADE / NOME ESCOLHIDO ============
function applyIdentity(name) {
  const idName = document.getElementById('identityName');
  if (idName && name) idName.textContent = name;
  const h1 = document.querySelector('h1');
  if (h1 && name) h1.textContent = name;
  if (name) document.title = name;
}

window.renameRobot = async function () {
  const current = (document.getElementById('identityName') || {}).textContent || 'Luna';
  const name = prompt('Escolha o nome do robô:', current);
  if (!name || !name.trim()) return;
  try {
    const res = await fetch('/api/profile/name', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim() })
    });
    const data = await res.json();
    if (data.success) {
      applyIdentity(data.identity.name);
      showNotification('✅ Nome atualizado: ' + data.identity.name, 'success');
    } else {
      showNotification('⚠️ ' + (data.error || 'Erro ao mudar o nome'), 'error');
    }
  } catch (e) {
    console.error('❌ Erro ao renomear:', e);
    showNotification('❌ Não consegui mudar o nome', 'error');
  }
};

// ============ HUMOR + ASSUNTOS ============
const EMOTION_LABELS = {
  JOY: 'alegre',
  CURIOSITY: 'curiosa',
  NEUTRAL: 'neutra',
  SADNESS: 'triste',
  ANGER: 'irritada',
  FEAR: 'receosa',
  SHAME: 'envergonhada',
  SURPRISE: 'surpresa',
  CALM: 'calma'
};

function emotionLabel(emotion) {
  const key = String(emotion || '').toUpperCase();
  return EMOTION_LABELS[key] || (key ? key.toLowerCase() : '—');
}

// Substitui o status na tela (nunca acumula).
function renderMood(mood) {
  if (!mood || typeof mood !== 'object') return;
  const happiness = Number(mood.happiness);
  const energy = Number(mood.energy);
  const stress = Number(mood.stress);
  lastMood = { ...mood };

  const setValue = (id, value) => {
    const el = document.getElementById(id);
    if (el && Number.isFinite(value)) el.textContent = Math.round(value);
  };
  setValue('happiness', happiness);
  setValue('energy', energy);
  setValue('stress', stress);

  const label = document.getElementById('emotionLabel');
  if (label) label.textContent = emotionLabel(mood.emotion);

  updateEyes({
    happiness: Number.isFinite(happiness) ? happiness : 50,
    energy: Number.isFinite(energy) ? energy : 50,
    stress: Number.isFinite(stress) ? stress : 50
  });
}

// Substitui os assuntos na tela (chips), sem innerHTML (evita injeção).
function renderTopics(topics) {
  const el = document.getElementById('topics');
  if (!el) return;
  const list = Array.isArray(topics) ? topics : [];
  const seen = new Set();
  el.textContent = '';

  for (const raw of list) {
    const value = String(raw || '').trim().toLowerCase();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    const chip = document.createElement('span');
    chip.className = 'topic-chip';
    chip.textContent = value;
    el.appendChild(chip);
  }
  if (seen.size === 0) el.textContent = '—';
}

function renderPersona(persona) {
  const el = document.getElementById('personaLabel');
  if (el) el.textContent = persona && persona.label ? persona.label : '—';
}

function renderChipList(id, values) {
  const el = document.getElementById(id);
  if (!el) return;
  const list = Array.isArray(values) ? values : [];
  const seen = new Set();
  el.textContent = '';

  for (const raw of list) {
    const value = String(raw || '').trim();
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    const chip = document.createElement('span');
    chip.className = 'topic-chip';
    chip.textContent = value;
    el.appendChild(chip);
  }
  if (seen.size === 0) el.textContent = '—';
}

const TRAIT_LABELS = {
  curious: "curiosa",
  friendly: "amigável",
  playful: "brincalhona",
  stubborn: "teimosa",
  calm: "calma",
  sarcastic: "sarcástica"
};

function traitLabels(traits) {
  return Object.entries(traits || {}).map(([name, value]) => {
    const label = TRAIT_LABELS[name] || name.replace(/_/g, " ");
    return `${label} ${Math.round(Number(value) * 100)}%`;
  });
}

function parseCommaList(text) {
  return String(text || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function setPersonalityStatus(message, tone = "info") {
  for (const id of ["personalityStatus", "settingsPersonalityStatus"]) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.textContent = message;
    el.style.color = tone === "error" ? "#fca5a5" : tone === "ok" ? "#86efac" : "#7dd3fc";
  }
}

function updatePersonalityChips(personality) {
  if (!personality) return;
  renderChipList("likes", personality.likes);
  renderChipList("dislikes", personality.dislikes);
  renderChipList("traits", traitLabels(personality.traits));
  renderChipList("settingsLikes", personality.likes);
  renderChipList("settingsDislikes", personality.dislikes);
  renderChipList("settingsTraits", traitLabels(personality.traits));
}

async function addGlobalPreferences(kind, inputId) {
  const input = document.getElementById(inputId);
  const items = parseCommaList(input?.value);
  if (!items.length) {
    setPersonalityStatus("Escreva algo antes de adicionar.", "error");
    return;
  }
  setPersonalityStatus("Salvando...");
  try {
    const body = kind === "like" ? { likes: items } : { dislikes: items };
    const res = await fetch("/api/profile/personality", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || "Não consegui salvar.");
    updatePersonalityChips(data.personality);
    input.value = "";
    const label = kind === "like" ? "gosto" : "desgosto";
    setPersonalityStatus(`${items.length} ${label}(s) adicionado(s).`, "ok");
  } catch (error) {
    setPersonalityStatus(error.message, "error");
  }
}

async function saveGlobalTrait(nameId, valueId) {
  const name = document.getElementById(nameId)?.value;
  const number = Number(document.getElementById(valueId)?.value);
  if (!name || !Number.isFinite(number)) {
    setPersonalityStatus("Escolha um traço válido.", "error");
    return;
  }
  setPersonalityStatus("Aplicando traço...");
  try {
    const res = await fetch("/api/profile/personality", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ traits: { [name]: number } })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || "Não consegui salvar.");
    updatePersonalityChips(data.personality);
    setPersonalityStatus(`Traço ${name} atualizado para ${Math.round(number * 100)}%.`, "ok");
  } catch (error) {
    setPersonalityStatus(error.message, "error");
  }
}

window.addGlobalPreferences = addGlobalPreferences;
window.saveGlobalTrait = saveGlobalTrait;

function formatWhen(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function memoryItem(meta, text) {
  const item = document.createElement('div');
  item.className = 'memItem';
  const metaEl = document.createElement('span');
  metaEl.className = 'memMeta';
  metaEl.textContent = meta;
  item.appendChild(metaEl);
  item.appendChild(document.createTextNode(text || ''));
  return item;
}

function renderDailyMemories(days) {
  const el = document.getElementById('dailyMemories');
  if (!el) return;
  const list = Array.isArray(days) ? days : [];
  el.textContent = '';
  if (list.length === 0) {
    el.textContent = '—';
    return;
  }
  for (const day of list) {
    const topics = Array.isArray(day.topics) && day.topics.length ? ` · ${day.topics.join(', ')}` : '';
    el.appendChild(memoryItem(day.date || '', `${day.summary || 'dia de conversas'}${topics}`));
  }
}

async function loadMemoryPanel() {
  try {
    const res = await fetch('/api/daily-memories?limit=5');
    if (!res.ok) return;
    const data = await res.json();
    renderDailyMemories(data.memories);
  } catch (e) {
    console.warn('⚠️ Memória geral indisponível:', e.message);
  }
}

window.searchMemories = async function () {
  const input = document.getElementById('memQuery');
  const results = document.getElementById('searchResults');
  if (!input || !results) return;

  const q = input.value.trim();
  if (!q) {
    results.textContent = 'Digite algo para buscar.';
    return;
  }

  const params = new URLSearchParams({ q, limit: '5' });
  if (/^\d{4}-\d{2}-\d{2}$/.test(q)) params.set('date', q);

  results.textContent = 'Buscando...';
  try {
    const res = await fetch(`/api/memory/search?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    results.textContent = '';

    const counts = data.counts || {};
    const total = (counts.interactions || 0) + (counts.contexts || 0) + (counts.important || 0) + (counts.daily || 0);
    if (total === 0) {
      results.textContent = 'Nada encontrado.';
      return;
    }

    for (const day of data.daily || []) {
      const topics = Array.isArray(day.topics) && day.topics.length ? ` · ${day.topics.join(', ')}` : '';
      results.appendChild(memoryItem(day.date || '', `${day.summary || ''}${topics}`));
    }
    for (const mem of data.important || []) {
      results.appendChild(memoryItem(`⭐ ${formatWhen(mem.createdAt)}`, `${mem.user || ''} → ${mem.bot || ''}`));
    }
    for (const mem of data.contexts || []) {
      results.appendChild(memoryItem(formatWhen(mem.date), `[${mem.tag || 'contexto'}] ${mem.summary || ''}`));
    }
    for (const mem of data.interactions || []) {
      results.appendChild(memoryItem(formatWhen(mem.createdAt), `${mem.user || ''} → ${mem.bot || ''}`));
    }
  } catch (e) {
    results.textContent = `Erro na busca: ${e.message}`;
  }
};

// ============ ESTILOS DE OLHOS (trocáveis) ============
const FACE_STYLES = [
  { id: 'classic', label: 'Clássico' },
  { id: 'anime', label: 'Anime' },
  { id: 'pixel', label: 'Pixel' },
  { id: 'visor', label: 'Visor' },
  { id: 'sleepy', label: 'Sono' }
];
const MOOD_CLASSES = ['happy', 'stressed', 'tired', 'neutral'];

function readFaceStyle() {
  try {
    const saved = localStorage.getItem('faceStyle');
    return FACE_STYLES.some((f) => f.id === saved) ? saved : 'classic';
  } catch {
    return 'classic';
  }
}

let faceStyle = readFaceStyle();

function applyFaceStyle(styleId) {
  const eyes = document.getElementById('eyes');
  if (!eyes) return;
  const valid = FACE_STYLES.some((f) => f.id === styleId) ? styleId : 'classic';
  faceStyle = valid;

  FACE_STYLES.forEach((f) => eyes.classList.remove(`style-${f.id}`));
  eyes.classList.add(`style-${valid}`);

  const btn = document.getElementById('faceBtn');
  const label = FACE_STYLES.find((f) => f.id === valid).label;
  if (btn) btn.textContent = `🎨 Olhos: ${label}`;
  selectOption(document.getElementById('settingsFaceStyle'), valid);

  try { localStorage.setItem('faceStyle', valid); } catch { /* modo privado */ }
}

window.cycleFace = function () {
  const index = FACE_STYLES.findIndex((f) => f.id === faceStyle);
  const next = FACE_STYLES[(index + 1) % FACE_STYLES.length];
  applyFaceStyle(next.id);
  if (typeof showNotification === 'function') showNotification(`👀 Estilo: ${next.label}`, 'success');
};

// ============ FUNÇÃO DOS OLHOS ============
function updateEyes(mood) {
  const eyes = document.getElementById('eyes');

  if (!eyes || !mood) return;

  const moodClass = mood.stress > 60 ? 'stressed'
    : mood.energy < 30 ? 'tired'
    : mood.happiness > 60 ? 'happy'
    : 'neutral';

  eyes.classList.remove(...MOOD_CLASSES);
  eyes.classList.add(moodClass);

  const mouth = document.getElementById('mouth');
  if (mouth) {
    mouth.classList.remove(...MOOD_CLASSES);
    mouth.classList.add(moodClass);
  }
}

// ============ BOTÃO DE SALVAR ============
async function saveManualState() {
  try {
    const saveBtn = document.getElementById('saveBtn');
    const originalText = saveBtn.textContent;
    
    saveBtn.textContent = 'Salvando...';
    saveBtn.disabled = true;
    
    const res = await fetch('/api/save-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    
    const data = await res.json();
    
    if (data.success) {
      showNotification('💾 Estado salvo com sucesso!', 'success');
      
      // Marca que próxima resposta será salva
      window.nextWillBeSaved = true;
      
      // Preenche automaticamente e envia
      setTimeout(() => {
        const input = document.getElementById('input');
        if (input) {
          input.value = 'Salve meu estado atual';
          send(); // Chama a função send() que agora existe!
        }
      }, 1000);
    }
    
  } catch (err) {
    showNotification('❌ Erro ao salvar estado', 'error');
    console.error(err);
  } finally {
    setTimeout(() => {
      const saveBtn = document.getElementById('saveBtn');
      if (saveBtn) {
        saveBtn.textContent = originalText || '💾 Salvar Estado';
        saveBtn.disabled = false;
      }
    }, 2000);
  }
}

// ============ NOTIFICAÇÕES ============
function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `notification ${type}`;
  notification.textContent = message;
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 12px 20px;
    background: ${type === 'success' ? '#10b981' : '#ef4444'};
    color: white;
    border-radius: 8px;
    z-index: 1000;
    animation: slideIn 0.3s ease;
  `;
  
  document.body.appendChild(notification);
  
  setTimeout(() => {
    notification.style.animation = 'slideOut 0.3s ease';
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

// ============ ADICIONA BOTÃO DE SALVAR ============
function addSaveButton() {
  // Verifica se já existe
  if (document.getElementById('saveBtn')) return;
  
  const button = document.createElement('button');
  button.id = 'saveBtn';
  button.onclick = saveManualState;
  button.innerHTML = '💾 Salvar Estado';
  button.style.cssText = `
    margin-left: 10px;
    background: #8b5cf6;
    color: white;
    border: none;
    padding: 12px 20px;
    border-radius: 10px;
    cursor: pointer;
    font-weight: bold;
  `;
  button.onmouseover = () => button.style.background = '#7c3aed';
  button.onmouseout = () => button.style.background = '#8b5cf6';
  
  // Adiciona após o botão de enviar
  const sendBtn = document.querySelector('button[onclick="send()"]');
  if (sendBtn) {
    sendBtn.parentNode.insertBefore(button, sendBtn.nextSibling);
  }
}

// ============ CORPO 3D: CONFIG ============
const VIEW_MODE_KEY = 'lunaViewMode';
const AUTO_ANIMATION_KEY = 'luna.autoAnimation';

function autoAnimationEnabled() {
  const el = document.getElementById('bodyAutoAnimation');
  if (el) return el.checked;
  try {
    return localStorage.getItem(AUTO_ANIMATION_KEY) !== 'off';
  } catch {
    return true;
  }
}

function setViewMode(mode) {
  const next = mode === 'body' ? 'body' : 'face';
  const face = document.getElementById('faceView');
  const body = document.getElementById('bodySection');
  const faceBtn = document.getElementById('viewFaceBtn');
  const bodyBtn = document.getElementById('viewBodyBtn');

  if (face) face.hidden = next !== 'face';
  if (body) body.hidden = next !== 'body';
  if (faceBtn) faceBtn.classList.toggle('active', next === 'face');
  if (bodyBtn) bodyBtn.classList.toggle('active', next === 'body');

  try {
    localStorage.setItem(VIEW_MODE_KEY, next);
  } catch {}

  syncSettingsAppearance();
  if (next === 'body' && window.Body3D && typeof window.Body3D.resize === 'function') {
    setTimeout(() => window.Body3D.resize(), 80);
  }
}
window.setViewMode = setViewMode;

function selectOption(select, value) {
  if (!select) return;
  select.value = value;
  const option = Array.from(select.options || []).find((item) => item.value === value);
  if (option) option.selected = true;
}

function syncSettingsAppearance() {
  const face = document.getElementById('faceView');
  const faceBtn = document.getElementById('settingsFaceMode');
  const bodyBtn = document.getElementById('settingsBodyMode');
  selectOption(document.getElementById('settingsFaceStyle'), faceStyle);
  if (faceBtn) faceBtn.classList.toggle('active', !(face && face.hidden));
  if (bodyBtn) bodyBtn.classList.toggle('active', Boolean(face && face.hidden));
}

function applyAnimation(animation, info) {
  if (!animation) return;
  if (window.Body3D) window.Body3D.setAnimation(animation);
  const select = document.getElementById('bodyAnimation');
  if (select) select.value = animation;
  if (info && info.reason) bodyStatus(`IA: ${animation} — ${info.reason}`);
}

async function saveAnimationChoice(animation) {
  if (window.Body3D) window.Body3D.setAnimation(animation);
  try {
    const res = await fetch('/api/body/animation', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ animation })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    bodyStatus(`Animação salva: ${animation}.`);
  } catch (e) {
    bodyStatus(`Erro: ${e.message}`);
  }
}

function setupAnimationControls() {
  const autoEl = document.getElementById('bodyAutoAnimation');
  if (autoEl) {
    try {
      autoEl.checked = localStorage.getItem(AUTO_ANIMATION_KEY) !== 'off';
    } catch {}
    autoEl.addEventListener('change', () => {
      try {
        localStorage.setItem(AUTO_ANIMATION_KEY, autoEl.checked ? 'on' : 'off');
      } catch {}
      if (autoEl.checked) loadCurrentState();
    });
  }

  const animEl = document.getElementById('bodyAnimation');
  if (animEl) {
    animEl.addEventListener('change', () => {
      if (autoEl && autoEl.checked) {
        autoEl.checked = false;
        try {
          localStorage.setItem(AUTO_ANIMATION_KEY, 'off');
        } catch {}
      }
      saveAnimationChoice(animEl.value);
    });
  }

  try {
    setViewMode(localStorage.getItem(VIEW_MODE_KEY) === 'body' ? 'body' : 'face');
  } catch {
    setViewMode('face');
  }
}

function bodyStatus(message) {
  const el = document.getElementById('bodyDialogStatus');
  if (el) el.textContent = message || '';
}

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(2)} MB`;
}

async function loadBodySettings() {
  try {
    const res = await fetch('/api/body');
    const data = await res.json();
    const model = data.model;
    const nameEl = document.getElementById('bodyName');
    const animEl = document.getElementById('bodyAnimation');
    if (model) {
      if (nameEl) nameEl.value = model.name || '';
      if (animEl) animEl.value = model.animation || 'normal';
      bodyStatus(`Modelo atual: ${model.name} (${model.format.toUpperCase()}, ${formatBytes(model.size)})`);
    } else {
      bodyStatus('Nenhum modelo salvo ainda.');
    }
  } catch (e) {
    bodyStatus('Não consegui ler a configuração do corpo.');
  }
}

window.openBodyDialog = function () {
  const dialog = document.getElementById('bodyDialog');
  if (!dialog) return;
  loadBodySettings();
  loadSettingsPanel();
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
};

window.closeBodyDialog = function () {
  const dialog = document.getElementById('bodyDialog');
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
};

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Falha ao ler o arquivo'));
    reader.readAsDataURL(file);
  });
}

window.uploadBodyModel = async function () {
  const fileEl = document.getElementById('bodyFile');
  const nameEl = document.getElementById('bodyName');
  const animEl = document.getElementById('bodyAnimation');
  const saveBtn = document.getElementById('bodySaveBtn');
  const file = fileEl && fileEl.files && fileEl.files[0];
  const animation = animEl ? animEl.value : 'normal';

  if (!file) {
    bodyStatus('Trocando animação...');
    try {
      const res = await fetch('/api/body/animation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ animation })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      bodyStatus('Animação salva.');
      if (window.Body3D) window.Body3D.setAnimation(animation);
    } catch (e) {
      bodyStatus(`Erro: ${e.message}`);
    }
    return;
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!['stl', 'glb', 'gltf'].includes(ext)) {
    bodyStatus('Formato inválido. Use .stl, .glb ou .gltf.');
    return;
  }
  if (file.size > 6 * 1024 * 1024) {
    bodyStatus('Arquivo maior que 6 MB.');
    return;
  }

  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Enviando...';
  }
  bodyStatus(`Enviando ${file.name} (${formatBytes(file.size)})...`);
  try {
    const dataUrl = await fileToBase64(file);
    const res = await fetch('/api/body', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: (nameEl && nameEl.value.trim()) || file.name.replace(/\.[^.]+$/, ''),
        format: ext,
        dataBase64: dataUrl,
        animation
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    bodyStatus(`Salvo: ${data.model.name} (${data.model.format.toUpperCase()}, ${formatBytes(data.model.size)}).`);
    if (window.Body3D) {
      window.Body3D.reload();
      window.Body3D.setAnimation(animation);
    }
    window.setViewMode('body');
  } catch (e) {
    bodyStatus(`Erro: ${e.message}`);
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Salvar';
    }
  }
};

window.importFromSketchfab = async function () {
  const urlEl = document.getElementById('sketchfabUrl');
  const animEl = document.getElementById('bodyAnimation');
  const btn = document.getElementById('sketchfabBtn');
  const input = urlEl ? urlEl.value.trim() : '';
  if (!input) {
    bodyStatus('Cole o link ou UID do Sketchfab.');
    return;
  }

  const animation = animEl ? animEl.value : 'normal';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Baixando...';
  }
  bodyStatus('Baixando do Sketchfab (só modelos com download liberado)...');

  try {
    const res = await fetch('/api/body/sketchfab', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: input, animation })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

    const author = data.source && data.source.author ? ` — ${data.source.author}` : '';
    bodyStatus(`Sketchfab: ${data.model.name} (${formatBytes(data.model.size)})${author}.`);
    if (window.Body3D) {
      window.Body3D.reload();
      window.Body3D.setAnimation(animation);
    }
    window.setViewMode('body');
  } catch (e) {
    bodyStatus(`Erro: ${e.message}`);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Baixar do Sketchfab';
    }
  }
};

function settingsStatus(message) {
  const el = document.getElementById('settingsStatus');
  if (el) el.textContent = message || '';
}

function renderSettingsMemories(days) {
  const el = document.getElementById('settingsDailyMemories');
  if (!el) return;
  const list = Array.isArray(days) ? days : [];
  el.textContent = '';
  if (list.length === 0) {
    el.textContent = 'Nenhuma memória ainda.';
    return;
  }
  for (const day of list) {
    const topics = Array.isArray(day.topics) && day.topics.length ? ` · ${day.topics.join(', ')}` : '';
    el.appendChild(memoryItem(day.date || '', `${day.summary || 'dia de conversas'}${topics}`));
  }
}

async function loadSettingsPanel() {
  const dateEl = document.getElementById('settingsMemoryDate');
  if (dateEl && !dateEl.value) dateEl.value = new Date().toISOString().slice(0, 10);

  try {
    const res = await fetch('/api/profile');
    if (res.ok) {
      const data = await res.json();
      const pers = data.personality || {};
      renderChipList('settingsLikes', pers.likes);
      renderChipList('settingsDislikes', pers.dislikes);
      renderChipList('settingsTraits', traitLabels(pers.traits));
      applyVoiceProfile(data.voice || pers.voice);
    }
  } catch (e) {
    console.warn('⚠️ Preferências indisponíveis:', e.message);
  }

  try {
    const res = await fetch('/api/daily-memories?limit=7');
    if (res.ok) {
      const data = await res.json();
      renderSettingsMemories(data.memories);
    }
  } catch (e) {
    console.warn('⚠️ Memórias indisponíveis:', e.message);
  }

  syncSettingsAppearance();
}
window.loadSettingsPanel = loadSettingsPanel;

function applyVoiceProfile(voice) {
  if (!voice) return;
  selectOption(document.getElementById('voiceStyle'), voice.style || 'neutro');
  selectOption(document.getElementById('voiceAttitude'), String(voice.attitude ?? 1));
  const hint = document.getElementById('voiceHint');
  if (hint) {
    const effective = voice.effective ?? voice.attitude ?? 1;
    const label = voice.effectiveLabel ? ` (${voice.effectiveLabel})` : '';
    hint.textContent = `Atitude efetiva agora: ${effective}/3${label}. O humor atual pode subir ou baixar.`;
  }
}

async function saveVoiceSettings() {
  const style = document.getElementById('voiceStyle')?.value || 'neutro';
  const attitude = Number(document.getElementById('voiceAttitude')?.value ?? 1);
  settingsStatus('Salvando voz...');
  try {
    const res = await fetch('/api/profile/voice', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ style, attitude })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    applyVoiceProfile(data.voice);
    settingsStatus(`Voz salva: ${data.voice.label} · atitude ${data.voice.attitude}/3.`);
  } catch (e) {
    settingsStatus(`Erro: ${e.message}`);
  }
}
window.saveVoiceSettings = saveVoiceSettings;

async function previewVoice() {
  const style = document.getElementById('voiceStyle')?.value || 'neutro';
  const attitude = Number(document.getElementById('voiceAttitude')?.value ?? 1);
  const messageEl = document.getElementById('voiceTestMessage');
  const message = messageEl ? messageEl.value.trim() : '';
  const out = document.getElementById('voicePreview');
  const btn = document.getElementById('voicePreviewBtn');
  if (out) out.textContent = 'Testando...';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Testando...';
  }
  try {
    const res = await fetch('/api/voice/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ style, attitude, message })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    if (out) out.textContent = data.preview || 'Sem resposta.';
    applyVoiceProfile(data.voice);
  } catch (e) {
    if (out) out.textContent = `Erro: ${e.message}`;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Testar';
    }
  }
}
window.previewVoice = previewVoice;

async function deleteMemoriesForDate() {
  const dateEl = document.getElementById('settingsMemoryDate');
  const date = dateEl ? dateEl.value : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    settingsStatus('Escolha uma data para apagar.');
    return;
  }
  if (typeof window.confirm === 'function' && !window.confirm(`Apagar todas as memórias de ${date}?`)) {
    return;
  }

  settingsStatus('Apagando...');
  try {
    const res = await fetch(`/api/memories/date/${encodeURIComponent(date)}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    const d = data.deleted || {};
    settingsStatus(`Apagado ${date}: ${d.interactions || 0} interações, ${d.contexts || 0} contextos, ${d.important || 0} importantes, ${d.daily || 0} resumo.`);
    await loadSettingsPanel();
    loadMemoryPanel();
    loadCurrentState();
  } catch (e) {
    settingsStatus(`Erro: ${e.message}`);
  }
}
window.deleteMemoriesForDate = deleteMemoriesForDate;

async function resetAllMemoryTables() {
  const includeState = Boolean(document.getElementById('resetIncludeState')?.checked);
  if (typeof window.confirm === 'function' && !window.confirm('Isso apaga as tabelas de memória. Continuar?')) {
    return;
  }
  const phrase = typeof window.prompt === 'function'
    ? window.prompt('Digite RESETAR para confirmar o reset:')
    : 'RESETAR';
  if (phrase !== 'RESETAR') {
    settingsStatus('Reset cancelado.');
    return;
  }

  settingsStatus('Resetando...');
  try {
    const res = await fetch('/api/memories/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'RESETAR', includeState })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    const d = data.deleted || {};
    settingsStatus(`Reset concluído: ${d.interactions || 0} interações, ${d.contexts || 0} contextos, ${d.important || 0} importantes, ${d.daily || 0} resumo.${includeState ? ' Estado do robô restaurado.' : ''}`);
    await loadSettingsPanel();
    loadMemoryPanel();
    loadCurrentState();
  } catch (e) {
    settingsStatus(`Erro: ${e.message}`);
  }
}
window.resetAllMemoryTables = resetAllMemoryTables;

window.removeBodyModel = async function () {
  if (typeof window.confirm === 'function' && !window.confirm('Remover o corpo 3D salvo?')) return;
  bodyStatus('Removendo...');
  try {
    const res = await fetch('/api/body', { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    bodyStatus('Modelo removido.');
    if (window.Body3D) window.Body3D.reload();
  } catch (e) {
    bodyStatus(`Erro: ${e.message}`);
  }
};

// ============ RONDA PROATIVA ============
let idleSetupDone = false;
let idleTimer = null;
let idleAttempts = 0;
let idleInFlight = false;
const idleTopicsSeen = [];
const idleRepliesSeen = [];
const idleIntentsSeen = [];
const IDLE_MAX_ATTEMPTS = 3;

function idleEnabled() {
  const el = document.getElementById('idleThoughts');
  return !!(el && el.checked);
}

function clearIdleTimer() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = null;
}

function scheduleIdleThought(delayMs) {
  clearIdleTimer();
  if (!idleSetupDone || !idleEnabled() || document.hidden || isSending) return;
  if (idleAttempts >= IDLE_MAX_ATTEMPTS) return;
  const base = idleAttempts === 0
    ? 30000 + Math.random() * 30000
    : 90000 + Math.random() * 60000;
  idleTimer = setTimeout(fireIdleThought, Number.isFinite(delayMs) ? delayMs : base);
}

async function fireIdleThought() {
  if (!idleSetupDone || !idleEnabled() || document.hidden || isSending || idleInFlight) return;
  idleInFlight = true;
  try {
    const res = await fetch('/api/idle-thought', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lastTopics: idleTopicsSeen.slice(-5),
        lastReplies: idleRepliesSeen.slice(-6),
        lastIntents: idleIntentsSeen.slice(-2)
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!data.success) {
      if (data.reason !== 'cooldown') idleAttempts = IDLE_MAX_ATTEMPTS;
      return;
    }
    idleAttempts += 1;
    if (data.topic) {
      idleTopicsSeen.push(data.topic);
      if (idleTopicsSeen.length > 5) idleTopicsSeen.shift();
    }
    if (data.reply) {
      idleRepliesSeen.push(data.reply);
      if (idleRepliesSeen.length > 6) idleRepliesSeen.shift();
    }
    if (data.intent) {
      idleIntentsSeen.push(data.intent);
      if (idleIntentsSeen.length > 2) idleIntentsSeen.shift();
    }
    appendChatMessage('bot', data.reply, { idle: true });
    lastReplyText = data.reply;
    updateSpeakButton();
    if (data.animation && autoAnimationEnabled()) {
      applyAnimation(data.animation, { name: data.animation, source: 'ronda' });
    }
    if (isAutoSpeakEnabled()) speakText(data.reply, lastMood);
  } catch (error) {
    console.warn('💭 Ronda indisponível:', error.message);
    idleAttempts += 1;
  } finally {
    idleInFlight = false;
    if (idleAttempts < IDLE_MAX_ATTEMPTS) scheduleIdleThought();
  }
}

function noteIdleActivity({ reset = false } = {}) {
  if (reset) idleAttempts = 0;
  if (!idleSetupDone) return;
  clearIdleTimer();
  scheduleIdleThought();
}

function setupIdleThoughts() {
  const toggle = document.getElementById('idleThoughts');
  if (!toggle) return;
  idleSetupDone = true;
  try {
    if (localStorage.getItem('luna_idle_thoughts') === '0') toggle.checked = false;
  } catch {}
  toggle.addEventListener('change', () => {
    try {
      localStorage.setItem('luna_idle_thoughts', toggle.checked ? '1' : '0');
    } catch {}
    idleAttempts = 0;
    if (toggle.checked) scheduleIdleThought();
    else clearIdleTimer();
  });
  const input = document.getElementById('input');
  if (input) input.addEventListener('input', () => noteIdleActivity({ reset: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearIdleTimer();
    else scheduleIdleThought();
  });
  scheduleIdleThought();
}

// ============ INICIALIZAÇÃO ============
document.addEventListener('DOMContentLoaded', () => {
  console.log('📄 DOM carregado - LunaTech pronta');
  
  // Verifica elementos
  console.log('Input:', document.getElementById('input') ? '✅' : '❌');
  console.log('Botão Enviar:', document.querySelector('button[onclick="send()"]') ? '✅' : '❌');
  console.log('Response:', document.getElementById('response') ? '✅' : '❌');
  console.log('Olhos:', document.getElementById('eyes') ? '✅' : '❌');
  
  // Adiciona botão de salvar
  addSaveButton();

  // Prepara controles de áudio (TTS desabilitado até existir resposta)
  updateSpeakButton();
  setRecordingUi(false);

  // Aplica o estilo de olhos salvo antes de carregar o humor
  applyFaceStyle(faceStyle);
  setupAnimationControls();

  // Carga o estado emocional real guardado (contexto → front) sin esperar al primer chat
  loadCurrentState();
  loadMemoryPanel();
  setupIdleThoughts();
  
  // Adiciona estilos CSS dinâmicos
  const style = document.createElement('style');
  style.textContent = `
    @keyframes slideIn {
      from { transform: translateX(100%); opacity: 0; }
      to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOut {
      from { transform: translateX(0); opacity: 1; }
      to { transform: translateX(100%); opacity: 0; }
    }
    .notification.success { background: #10b981 !important; }
    .notification.error { background: #ef4444 !important; }
  `;
  document.head.appendChild(style);
  
  // Foco automático no input
  const input = document.getElementById('input');
  if (input) input.focus();
});

// ============ ENTER PARA ENVIAR / BUSCAR ============
document.addEventListener('keypress', (e) => {
  if (e.key !== 'Enter') return;
  const chatInput = document.getElementById('input');
  const memInput = document.getElementById('memQuery');
  if (chatInput && document.activeElement === chatInput) {
    send();
  } else if (memInput && document.activeElement === memInput) {
    e.preventDefault();
    searchMemories();
  }
});
// ============ TTS: OUVIR A RESPOSTA EM VOZ ALTA ============
const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

function getPortugueseVoice() {
  if (!speechSupported) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  const ptVoices = voices.filter(v => /^pt([-_]|$)/i.test(v.lang));
  return ptVoices.find(v => /^pt[-_]BR/i.test(v.lang)) || ptVoices[0] || null;
}

function isAutoSpeakEnabled() {
  const el = document.getElementById('autoSpeak');
  return !!(el && el.checked);
}

function setSpeakButtonState(speaking) {
  const btn = document.getElementById('speakBtn');
  if (!btn) return;
  btn.textContent = speaking ? '⏹ Parar' : '🔊 Ouvir';
  btn.classList.toggle('speaking', speaking);
}

function stopSpeaking() {
  if (!speechSupported) return;
  window.speechSynthesis.cancel();
  setSpeakButtonState(false);
}

function ttsProsody(mood) {
  const energy = Number(mood?.energy ?? 50);
  const stress = Number(mood?.stress ?? 50);
  const happiness = Number(mood?.happiness ?? 50);
  let rate = 1;
  let pitch = 1;
  if (energy <= 30) rate -= 0.1;
  if (stress >= 70) {
    rate += 0.08;
    pitch -= 0.05;
  }
  if (happiness >= 75) pitch += 0.08;
  if (happiness <= 25) {
    rate -= 0.05;
    pitch -= 0.05;
  }
  return { rate, pitch };
}

function speakText(text, mood = lastMood) {
  if (!speechSupported) {
    showNotification('Seu navegador não suporta leitura em voz alta', 'error');
    return;
  }
  const clean = String(text || '').trim();
  if (!clean) return;

  stopSpeaking();
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = 'pt-BR';
  const prosody = ttsProsody(mood);
  utter.rate = prosody.rate;
  utter.pitch = prosody.pitch;
  const voice = getPortugueseVoice();
  if (voice) utter.voice = voice;

  utter.onstart = () => setSpeakButtonState(true);
  utter.onend = () => setSpeakButtonState(false);
  utter.onerror = (event) => {
    if (event.error !== 'interrupted' && event.error !== 'canceled') {
      console.warn('⚠️ TTS:', event.error);
    }
    setSpeakButtonState(false);
  };

  window.speechSynthesis.speak(utter);
}

function updateSpeakButton() {
  const btn = document.getElementById('speakBtn');
  if (btn) btn.disabled = !(lastReplyText && lastReplyText.trim());
}

window.toggleSpeak = function () {
  if (!speechSupported) {
    showNotification('Seu navegador não suporta leitura em voz alta', 'error');
    return;
  }
  if (window.speechSynthesis.speaking) {
    stopSpeaking();
    return;
  }
  const responseEl = document.getElementById('response');
  const text = lastReplyText || (responseEl ? responseEl.textContent : '');
  if (!text.trim() || text === 'Pensando... 🤖' || text === 'Digitando...') {
    showNotification('Ainda não há resposta para ouvir', 'error');
    return;
  }
  speakText(text);
};

if (speechSupported) {
  window.speechSynthesis.onvoiceschanged = () => getPortugueseVoice();
}

// ============ GRAVAÇÃO DE ÁUDIO + TRANSCRIÇÃO ============
let mediaRecorder = null;
let recordedChunks = [];
let activeStream = null;
let isRecording = false;
let isTranscribing = false;

function pickAudioMimeType() {
  if (typeof window.MediaRecorder === 'undefined' ||
      typeof window.MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  return candidates.find(type => window.MediaRecorder.isTypeSupported(type)) || '';
}

function setRecordingUi(recording) {
  const btn = document.getElementById('micBtn');
  const status = document.getElementById('recordingStatus');
  if (btn) {
    btn.classList.toggle('recording', recording);
    if (!isTranscribing) btn.textContent = recording ? '⏹ Parar' : '🎤 Gravar';
  }
  if (status) status.classList.toggle('hidden', !recording);
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Falha ao ler o áudio'));
    reader.readAsDataURL(blob);
  });
}

async function transcribeBlob(blob) {
  const btn = document.getElementById('micBtn');
  const input = document.getElementById('input');
  isTranscribing = true;
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Transcrevendo…';
  }

  try {
    const audio = await blobToBase64(blob);
    const res = await fetch('/api/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audio, mimeType: blob.type || 'audio/webm' })
    });

    let data = {};
    try { data = await res.json(); } catch { /* resposta sem JSON */ }

    if (!res.ok || !data.success) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }

    if (input) {
      input.value = data.text;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
    showNotification('🎤 Transcrito! Revise e envie.', 'success');
  } catch (err) {
    console.error('❌ Erro na transcrição:', err);
    showNotification('❌ ' + (err.message || 'Não consegui transcrever o áudio'), 'error');
  } finally {
    isTranscribing = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = '🎤 Gravar';
    }
  }
}

async function startRecording() {
  if (isTranscribing) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showNotification('Seu navegador não suporta gravação de áudio', 'error');
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    activeStream = stream;
    recordedChunks = [];

    const mimeType = pickAudioMimeType();
    mediaRecorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);

    mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) recordedChunks.push(event.data);
    };

    mediaRecorder.onstop = async () => {
      const blob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      recordedChunks = [];
      if (activeStream) {
        activeStream.getTracks().forEach(track => track.stop());
        activeStream = null;
      }
      mediaRecorder = null;
      isRecording = false;
      setRecordingUi(false);
      if (blob.size > 0) {
        await transcribeBlob(blob);
      } else {
        showNotification('Nada foi gravado', 'error');
      }
    };

    mediaRecorder.start();
    isRecording = true;
    setRecordingUi(true);
  } catch (err) {
    console.error('❌ Erro ao gravar:', err);
    const message = err && err.name === 'NotAllowedError'
      ? 'Permissão do microfone negada. Libere o microfone no navegador.'
      : (err.message || 'Não consegui acessar o microfone');
    showNotification('❌ ' + message, 'error');
    if (activeStream) {
      activeStream.getTracks().forEach(track => track.stop());
      activeStream = null;
    }
    isRecording = false;
    setRecordingUi(false);
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
}

window.toggleRecording = function () {
  if (isTranscribing) return;
  if (isRecording) stopRecording();
  else startRecording();
};
