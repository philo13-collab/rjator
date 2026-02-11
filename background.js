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

const NOTIFICATION_ICON = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='128' height='128' viewBox='0 0 128 128'><rect width='128' height='128' rx='20' fill='#2655f6'/><text x='64' y='76' text-anchor='middle' font-size='58' font-family='Arial, sans-serif' fill='white'>T</text></svg>`)}`;

function sanitizeFilenamePart(value) {
  const cleaned = (value || '없음')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || '없음';
}

function makeFilename({ domain, title }) {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const safeDomain = sanitizeFilenamePart(domain || 'unknown');
  const safeTitle = sanitizeFilenamePart(title || 'untitled').slice(0, 120);
  return `${yyyy}-${mm}-${dd}__${safeDomain}__${safeTitle}.txt`;
}

async function getStorageData() {
  try {
    const data = await chrome.storage.sync.get(DEFAULT_STORAGE);
    if (!data?.profiles?.length) return structuredClone(DEFAULT_STORAGE);
    return data;
  } catch (e) {
    const data = await chrome.storage.local.get(DEFAULT_STORAGE);
    if (!data?.profiles?.length) return structuredClone(DEFAULT_STORAGE);
    return data;
  }
}

function applyPreset(profile) {
  if (profile.matchPreset === 'strict') {
    return {
      ...profile,
      caseInsensitive: false,
      whitespaceNormalized: false
    };
  }
  if (profile.matchPreset === 'lenient') {
    return {
      ...profile,
      caseInsensitive: true,
      whitespaceNormalized: true
    };
  }
  return {
    ...profile,
    caseInsensitive: profile.caseInsensitive !== false,
    whitespaceNormalized: profile.whitespaceNormalized !== false
  };
}

function notify(message) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: NOTIFICATION_ICON,
    title: '앵커 구간 텍스트 추출기',
    message
  });
}

async function runExtraction() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    notify('활성 탭을 찾을 수 없습니다.');
    return;
  }

  const storageData = await getStorageData();
  const selected = storageData.profiles.find((p) => p.id === storageData.selectedProfileId) || storageData.profiles[0];
  const profile = applyPreset(selected || DEFAULT_PROFILE);

  if (!profile.startAnchor?.trim()) {
    notify('시작 앵커를 먼저 설정해 주세요. (옵션 페이지)');
    return;
  }
  if (!profile.endAnchor?.trim()) {
    notify('종료 앵커를 먼저 설정해 주세요. (옵션 페이지)');
    return;
  }

  let response;
  try {
    response = await chrome.tabs.sendMessage(tab.id, {
      type: 'RUN_EXTRACTION',
      profile
    });
  } catch (e) {
    notify('이 페이지에서는 추출을 실행할 수 없습니다. 페이지를 새로고침 후 다시 시도해 주세요.');
    return;
  }

  if (!response?.ok) {
    notify(response?.error || '추출 중 오류가 발생했습니다.');
    return;
  }

  const filename = makeFilename({ domain: response.domain, title: response.title });
  const dataUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(response.text)}`;

  try {
    await chrome.downloads.download({
      url: dataUrl,
      filename,
      saveAs: false,
      conflictAction: 'uniquify'
    });
  } catch (e) {
    notify(`파일 저장 실패: ${e.message || '알 수 없는 오류'}`);
    return;
  }

  let message = `저장 완료: ${filename}`;
  if (profile.saveAndCopyClipboard) {
    if (response.clipboard?.ok) {
      message += ' / 클립보드 복사 완료';
    } else {
      message += ` / 클립보드 복사 실패: ${response.clipboard?.error || '권한 또는 페이지 제한'}`;
    }
  }

  notify(message);
}

chrome.commands.onCommand.addListener((command) => {
  if (command === 'extract-anchor-range') {
    runExtraction();
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  const data = await getStorageData();
  if (!data?.profiles?.length) {
    await chrome.storage.local.set(DEFAULT_STORAGE);
  }
});
