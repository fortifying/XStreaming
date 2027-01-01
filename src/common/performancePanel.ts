export type PerformanceMetricKey =
  | 'resolution'
  | 'playtime'
  | 'rtt'
  | 'jit'
  | 'fps'
  | 'framegen'
  | 'fd'
  | 'pl'
  | 'bitrate'
  | 'dt'
  | 'battery';

export type PerformanceItems = Record<PerformanceMetricKey, boolean>;

export const PERFORMANCE_METRIC_KEYS: PerformanceMetricKey[] = [
  'resolution',
  'playtime',
  'rtt',
  'jit',
  'fps',
  'framegen',
  'fd',
  'pl',
  'bitrate',
  'dt',
  'battery',
];

export const DEFAULT_PERFORMANCE_ITEMS: PerformanceItems = {
  resolution: true,
  playtime: true,
  rtt: true,
  jit: true,
  fps: true,
  framegen: true,
  fd: true,
  pl: true,
  bitrate: true,
  dt: true,
  battery: true,
};

export const MINIMAL_PERFORMANCE_ITEMS: PerformanceItems = {
  resolution: false,
  playtime: false,
  rtt: true,
  jit: false,
  fps: true,
  framegen: false,
  fd: false,
  pl: false,
  bitrate: true,
  dt: false,
  battery: true,
};

export const PERFORMANCE_METRIC_LABEL_KEYS: Record<
  PerformanceMetricKey,
  string
> = {
  resolution: 'PerfMetricResolution',
  playtime: 'PerfMetricPlaytime',
  rtt: 'PerfMetricRtt',
  jit: 'PerfMetricJit',
  fps: 'PerfMetricFps',
  framegen: 'PerfMetricFrameGen',
  fd: 'PerfMetricFd',
  pl: 'PerfMetricPl',
  bitrate: 'PerfMetricBitrate',
  dt: 'PerfMetricDt',
  battery: 'PerfMetricBattery',
};

export const normalizePerformanceItems = (
  value: unknown,
): PerformanceItems => {
  const source =
    value && typeof value === 'object'
      ? (value as Partial<Record<PerformanceMetricKey, unknown>>)
      : {};
  const result: PerformanceItems = {...DEFAULT_PERFORMANCE_ITEMS};
  for (const key of PERFORMANCE_METRIC_KEYS) {
    if (typeof source[key] === 'boolean') {
      result[key] = source[key] as boolean;
    }
  }
  return result;
};
