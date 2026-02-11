function isWhitespaceChar(ch) {
  return /\s/.test(ch);
}

function isIgnorablePunctuation(ch) {
  return /[\p{P}\p{S}]/u.test(ch);
}

function normalizeWithMap(source, options) {
  const outChars = [];
  const mapToOriginal = [];
  let prevWasSpace = false;

  for (let i = 0; i < source.length; i += 1) {
    let ch = source[i];

    if (options.lenient && isIgnorablePunctuation(ch)) {
      continue;
    }

    if (options.whitespaceNormalized && isWhitespaceChar(ch)) {
      if (prevWasSpace) {
        continue;
      }
      ch = ' ';
      prevWasSpace = true;
    } else {
      prevWasSpace = false;
    }

    if (options.caseInsensitive) {
      ch = ch.toLocaleLowerCase();
    }

    outChars.push(ch);
    mapToOriginal.push(i);
  }

  return {
    text: outChars.join(''),
    mapToOriginal
  };
}

function normalizeAnchor(anchor, options) {
  return normalizeWithMap(anchor, options).text;
}

function findAllOccurrences(haystack, needle) {
  const positions = [];
  if (!needle) return positions;

  let fromIndex = 0;
  while (fromIndex <= haystack.length - needle.length) {
    const found = haystack.indexOf(needle, fromIndex);
    if (found === -1) break;
    positions.push(found);
    fromIndex = found + 1;
  }
  return positions;
}

function pickOccurrence(positions, occurrence) {
  if (!positions.length) {
    return { ok: false, error: 'not_found' };
  }

  const n = Number(occurrence);
  if (!Number.isInteger(n) || n === 0) {
    return { ok: false, error: 'bad_occurrence' };
  }

  if (n > 0) {
    const idx = n - 1;
    if (idx >= positions.length) return { ok: false, error: 'out_of_range' };
    return { ok: true, index: positions[idx], hitNumber: n, total: positions.length };
  }

  const reverseIdx = positions.length + n;
  if (reverseIdx < 0) {
    return { ok: false, error: 'out_of_range' };
  }
  return { ok: true, index: positions[reverseIdx], hitNumber: n, total: positions.length };
}

function cleanOutputSpacesKeepLines(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' '))
    .join('\n');
}

function buildOptions(profile) {
  return {
    caseInsensitive: !!profile.caseInsensitive,
    whitespaceNormalized: !!profile.whitespaceNormalized,
    lenient: profile.matchPreset === 'lenient'
  };
}

function extractRangeFromBody(profile) {
  const bodyText = document.body?.innerText || '';
  if (!bodyText.trim()) {
    return { ok: false, error: '페이지 본문 텍스트를 찾을 수 없습니다.' };
  }

  const options = buildOptions(profile);
  const normalized = normalizeWithMap(bodyText, options);
  const normalizedStartAnchor = normalizeAnchor(profile.startAnchor || '', options);
  const normalizedEndAnchor = normalizeAnchor(profile.endAnchor || '', options);

  if (!normalizedStartAnchor) {
    return { ok: false, error: '시작 앵커가 비어 있습니다.' };
  }
  if (!normalizedEndAnchor) {
    return { ok: false, error: '종료 앵커가 비어 있습니다.' };
  }

  const startPositions = findAllOccurrences(normalized.text, normalizedStartAnchor);
  const chosenStart = pickOccurrence(startPositions, profile.startOccurrence);
  if (!chosenStart.ok) {
    if (chosenStart.error === 'bad_occurrence') {
      return { ok: false, error: '시작 발생 순번은 0이 아닌 정수여야 합니다.' };
    }
    return { ok: false, error: '시작 앵커를 찾지 못했거나 지정한 시작 발생 순번이 범위를 벗어났습니다.' };
  }

  const endPositions = findAllOccurrences(normalized.text, normalizedEndAnchor);
  const chosenEnd = pickOccurrence(endPositions, profile.endOccurrence);
  if (!chosenEnd.ok) {
    if (chosenEnd.error === 'bad_occurrence') {
      return { ok: false, error: '종료 발생 순번은 0이 아닌 정수여야 합니다.' };
    }
    return { ok: false, error: '종료 앵커를 찾지 못했거나 지정한 종료 발생 순번이 범위를 벗어났습니다.' };
  }

  const startNormStart = chosenStart.index;
  const startNormEnd = chosenStart.index + normalizedStartAnchor.length - 1;
  const endNormStart = chosenEnd.index;
  const endNormEnd = chosenEnd.index + normalizedEndAnchor.length - 1;

  if (endNormEnd < startNormStart) {
    return {
      ok: false,
      error: '선택한 시작/종료 발생 순번으로 계산한 구간이 올바르지 않습니다. (종료가 시작보다 앞에 있음)'
    };
  }

  const originalStart = normalized.mapToOriginal[startNormStart];
  const originalEnd = normalized.mapToOriginal[endNormEnd];

  if (originalStart == null || originalEnd == null || originalEnd < originalStart) {
    return { ok: false, error: '원본 텍스트 인덱스 매핑에 실패했습니다.' };
  }

  let extracted = bodyText.slice(originalStart, originalEnd + 1);
  if (profile.cleanSpacesKeepLines) {
    extracted = cleanOutputSpacesKeepLines(extracted);
  }

  return {
    ok: true,
    text: extracted
  };
}

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e?.message || '클립보드 접근 불가' };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'RUN_EXTRACTION') {
    return;
  }

  (async () => {
    const result = extractRangeFromBody(message.profile || {});
    if (!result.ok) {
      sendResponse(result);
      return;
    }

    let clipboard = undefined;
    if (message.profile?.saveAndCopyClipboard) {
      clipboard = await copyToClipboard(result.text);
    }

    sendResponse({
      ok: true,
      text: result.text,
      title: document.title || 'untitled',
      domain: location.hostname || 'unknown',
      clipboard
    });
  })();

  return true;
});
