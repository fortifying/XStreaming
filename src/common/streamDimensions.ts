export function streamDimensions(resolution: number) {
  const height = resolution === 1440 ? 1440 : resolution === 720 ? 720 : 1080;
  const width = (height * 16) / 9;
  return {
    horizontal: width,
    vertical: height,
    preferredWidth: width,
    preferredHeight: height,
    safeAreaLeft: 0,
    safeAreaTop: 0,
    safeAreaRight: width,
    safeAreaBottom: height,
    supportsCustomResolution: true,
  };
}

export function streamOs(resolution: number) {
  if (resolution === 1081 || resolution === 1440) {
    return 'tizen';
  }
  return resolution === 1080 ? 'windows' : 'android';
}

export function formatStreamResolution(
  requested: number,
  received?: string,
  fsrOutput?: string,
  webFsr = false,
) {
  if (!received) return '';
  const size = received.replace(/\s*[xX×]\s*/, '×').trim();
  const normalizedFsr = fsrOutput
    ? fsrOutput.replace(/\s*[xX×]\s*/, '×').trim()
    : '';
  const hasUpscaledFsr = !!normalizedFsr && normalizedFsr !== size;
  const hasSameResFsr = (!!normalizedFsr && normalizedFsr === size) || webFsr;

  const tags: string[] = [];
  if (requested === 1081) {
    tags.push('HQ');
  }
  if (requested === 1440 && size !== '2560×1440') {
    tags.push('1440p↓');
  }
  if (hasSameResFsr) {
    tags.push('FSR');
  }
  const tagText = tags.length > 0 ? ` (${tags.join(' + ')})` : '';
  const upscaleText = hasUpscaledFsr ? ` → FSR ${normalizedFsr}` : '';
  return `${size}${tagText}${upscaleText}`;
}
