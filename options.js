const DEFAULT_PROFILE = {
  id: 'default',
  name: '기본 프로필',
  startAnchor: '',
  endAnchor: '',
  startOccurrence: 1,
  endOccurrence: 1,
  matchPreset: 'recommended',
  caseInsensitive: true,
  whitespaceNormalized: true,
  cleanSpacesKeepLines: false,
  saveAndCopyClipboard: false
};

const DEFAULT_STORAGE = {
  profiles: [DEFAULT_PROFILE],
  selectedProfileId: 'default'
};

const els = {
  profileSelect: document.getElementById('profileSelect'),
  newProfileBtn: document.getElementById('newProfileBtn'),
  renameProfileBtn: document.getElementById('renameProfileBtn'),
  deleteProfileBtn: document.getElementById('deleteProfileBtn'),
  startAnchor: document.getElementById('startAnchor'),
  endAnchor: document.getElementById('endAnchor'),
  startOccurrence: document.getElementById('startOccurrence'),
  endOccurrence: document.getElementById('endOccurrence'),
  matchPreset: document.getElementById('matchPreset'),
  caseInsensitive: document.getElementById('caseInsensitive'),
  whitespaceNormalized: document.getElementById('whitespaceNormalized'),
  cleanSpacesKeepLines: document.getElementById('cleanSpacesKeepLines'),
  saveAndCopyClipboard: document.getElementById('saveAndCopyClipboard'),
  saveBtn: document.getElementById('saveBtn'),
  status: document.getElementById('status')
};

let state = structuredClone(DEFAULT_STORAGE);

function makeId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function showStatus(message, isError = false) {
  els.status.textContent = message;
  els.status.style.color = isError ? '#d00' : '#0a6';
  if (!isError) {
    setTimeout(() => {
      if (els.status.textContent === message) {
        els.status.textContent = '';
      }
    }, 2200);
  }
}

async function getStorage() {
  try {
    const loaded = await chrome.storage.sync.get(DEFAULT_STORAGE);
    if (!loaded?.profiles?.length) return structuredClone(DEFAULT_STORAGE);
    return loaded;
  } catch (e) {
    const loaded = await chrome.storage.local.get(DEFAULT_STORAGE);
    if (!loaded?.profiles?.length) return structuredClone(DEFAULT_STORAGE);
    return loaded;
  }
}

async function setStorage(next) {
  try {
    await chrome.storage.sync.set(next);
  } catch (e) {
    await chrome.storage.local.set(next);
  }
}

function selectedProfile() {
  return state.profiles.find((p) => p.id === state.selectedProfileId) || state.profiles[0];
}

function renderProfileList() {
  const currentId = state.selectedProfileId;
  els.profileSelect.innerHTML = '';
  state.profiles.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    els.profileSelect.appendChild(opt);
  });
  els.profileSelect.value = currentId;
}

function applyPresetUiBehavior() {
  const preset = els.matchPreset.value;
  const lock = preset === 'strict' || preset === 'lenient';
  els.caseInsensitive.disabled = lock;
  els.whitespaceNormalized.disabled = lock;

  if (preset === 'strict') {
    els.caseInsensitive.checked = false;
    els.whitespaceNormalized.checked = false;
  } else if (preset === 'lenient') {
    els.caseInsensitive.checked = true;
    els.whitespaceNormalized.checked = true;
  }
}

function fillForm(profile) {
  els.startAnchor.value = profile.startAnchor || '';
  els.endAnchor.value = profile.endAnchor || '';
  els.startOccurrence.value = profile.startOccurrence ?? 1;
  els.endOccurrence.value = profile.endOccurrence ?? 1;
  els.matchPreset.value = profile.matchPreset || 'recommended';
  els.caseInsensitive.checked = profile.caseInsensitive !== false;
  els.whitespaceNormalized.checked = profile.whitespaceNormalized !== false;
  els.cleanSpacesKeepLines.checked = !!profile.cleanSpacesKeepLines;
  els.saveAndCopyClipboard.checked = !!profile.saveAndCopyClipboard;
  applyPresetUiBehavior();
}

function readForm(profileId, profileName) {
  return {
    id: profileId,
    name: profileName,
    startAnchor: els.startAnchor.value,
    endAnchor: els.endAnchor.value,
    startOccurrence: parseInt(els.startOccurrence.value, 10),
    endOccurrence: parseInt(els.endOccurrence.value, 10),
    matchPreset: els.matchPreset.value,
    caseInsensitive: !!els.caseInsensitive.checked,
    whitespaceNormalized: !!els.whitespaceNormalized.checked,
    cleanSpacesKeepLines: !!els.cleanSpacesKeepLines.checked,
    saveAndCopyClipboard: !!els.saveAndCopyClipboard.checked
  };
}

function validateProfile(profile) {
  if (!Number.isInteger(profile.startOccurrence) || profile.startOccurrence === 0) {
    return '시작 발생 순번은 0이 아닌 정수여야 합니다.';
  }
  if (!Number.isInteger(profile.endOccurrence) || profile.endOccurrence === 0) {
    return '종료 발생 순번은 0이 아닌 정수여야 합니다.';
  }
  return null;
}

async function load() {
  state = await getStorage();
  if (!state.profiles?.length) {
    state = structuredClone(DEFAULT_STORAGE);
    await setStorage(state);
  }
  if (!state.profiles.some((p) => p.id === state.selectedProfileId)) {
    state.selectedProfileId = state.profiles[0].id;
  }

  renderProfileList();
  fillForm(selectedProfile());
}

els.profileSelect.addEventListener('change', () => {
  state.selectedProfileId = els.profileSelect.value;
  fillForm(selectedProfile());
});

els.matchPreset.addEventListener('change', applyPresetUiBehavior);

els.newProfileBtn.addEventListener('click', async () => {
  const name = prompt('새 프로필 이름을 입력하세요.', '새 프로필');
  if (!name) return;

  const created = {
    ...structuredClone(DEFAULT_PROFILE),
    id: makeId(),
    name: name.trim() || '새 프로필'
  };
  state.profiles.push(created);
  state.selectedProfileId = created.id;

  await setStorage(state);
  renderProfileList();
  fillForm(created);
  showStatus('새 프로필을 만들었습니다.');
});

els.renameProfileBtn.addEventListener('click', async () => {
  const current = selectedProfile();
  if (!current) return;

  const name = prompt('변경할 프로필 이름을 입력하세요.', current.name);
  if (!name) return;

  current.name = name.trim() || current.name;
  await setStorage(state);
  renderProfileList();
  showStatus('프로필 이름을 변경했습니다.');
});

els.deleteProfileBtn.addEventListener('click', async () => {
  if (state.profiles.length <= 1) {
    showStatus('프로필은 최소 1개가 필요합니다.', true);
    return;
  }
  const current = selectedProfile();
  if (!current) return;

  const ok = confirm(`'${current.name}' 프로필을 삭제할까요?`);
  if (!ok) return;

  state.profiles = state.profiles.filter((p) => p.id !== current.id);
  state.selectedProfileId = state.profiles[0].id;
  await setStorage(state);

  renderProfileList();
  fillForm(selectedProfile());
  showStatus('프로필을 삭제했습니다.');
});

els.saveBtn.addEventListener('click', async () => {
  const current = selectedProfile();
  if (!current) return;

  const next = readForm(current.id, current.name);
  const error = validateProfile(next);
  if (error) {
    showStatus(error, true);
    return;
  }

  const idx = state.profiles.findIndex((p) => p.id === current.id);
  state.profiles[idx] = next;
  await setStorage(state);
  showStatus('저장되었습니다.');
});

load();
