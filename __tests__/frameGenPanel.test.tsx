import React from 'react';
import {beforeEach, expect, jest, test} from '@jest/globals';
import renderer, {act} from 'react-test-renderer';
import PerfPanel from '../src/components/PerfPanel';
import {sampleFrameGeneration} from '../src/common/frameGenStats';

jest.mock('react-native', () => ({
  StyleSheet: {create: (styles: object) => styles},
  View: 'View',
  NativeModules: {BatteryModule: {getBatteryLevel: async () => 60}},
}));
jest.mock('react-native-paper', () => ({Text: 'Text'}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({t: (s: string) => s}),
}));
let mockMultiplier = 2;
let mockPerfItems: any = undefined;
beforeEach(() => {
  mockMultiplier = 2;
  mockPerfItems = undefined;
});
jest.mock('../src/store/settingStore', () => ({
  SETTINGS_CHANGED_EVENT: 'SETTINGS_CHANGED',
  getSettings: () => ({
    framegen_multiplier: mockMultiplier,
    framegen_model: 0,
    framegen_quality: 1,
    performance_style: true,
    performance_items: mockPerfItems,
  }),
}));
jest.mock('../src/common/settings/xcloud', () => ({
  getXcloudRegionFlag: () => '',
}));

test('panel shows WebRTC FPS and the Vulkan failure, then clears it on recovery', async () => {
  const failureReason = 'LSFG Vulkan · maxPerStageResources 128 < 226';
  const failed = sampleFrameGeneration(
    {state: 'failed', failureReason},
    null,
    0,
  );
  const render = (framegen: unknown) => (
    <PerfPanel performance={{fps: 29, framegen}} />
  );
  let panel!: renderer.ReactTestRenderer;
  await act(async () => {
    panel = renderer.create(render(failed.framegen));
  });
  try {
    const text = () => JSON.stringify(panel.toJSON());
    expect(text()).toContain('FPS: 29');
    expect(text()).toContain(failureReason);
    expect(text()).not.toContain('0.0 (0.0+0.0)');
    act(() =>
      panel.update(
        render({
          kernel: 'LSFG Vulkan',
          multiplier: 2,
          rawFps: 30,
          generatedFps: 29,
          totalFps: 59,
        }),
      ),
    );
    expect(text()).toContain('FPS: 59.0 (30.0+29.0)');
    expect(text()).not.toContain(failureReason);
  } finally {
    act(() => panel.unmount());
  }
});

test('shows the LSFG submitted ratio separately from the current display rate', async () => {
  mockMultiplier = 3;
  const render = (stats: object) => (
    <PerfPanel
      performance={{framegen: {multiplier: 3, displayHz: 164.99, ...stats}}}
    />
  );
  let panel!: renderer.ReactTestRenderer;
  await act(async () => {
    panel = renderer.create(render({postedMultiplier: 2}));
  });
  try {
    const text = () => JSON.stringify(panel.toJSON());
    expect(text()).toContain('3× → LsfgPosted 2.0× · 165 Hz');
    act(() => panel.update(render({postedMultiplier: 2.3})));
    expect(text()).toContain('3× → LsfgPosted 2.3×');
    act(() => panel.update(render({postedMultiplier: 3, displayHz: 119.88})));
    expect(text()).toContain('LSFG 3× · 120 Hz');
    expect(text()).not.toContain('→');
    act(() => panel.update(render({displayHz: 0})));
    expect(text()).not.toContain(' Hz');
    act(() => panel.update(render({backend: 'wfg_fast', multiplier: 2})));
    expect(text()).toContain('FrameGenBackendWfgFast');
    expect(text()).not.toContain(' Hz');
    expect(text()).not.toContain('LsfgPosted');
    mockMultiplier = 0;
    act(() =>
      panel.update(
        render({multiplier: 1, detectedFps: 60, limitReason: 'refresh'}),
      ),
    );
    expect(text()).not.toContain('LsfgRefresh');
  } finally {
    act(() => panel.unmount());
  }
});

test('explains load and refresh limits and removes the hint on recovery', async () => {
  let panel!: renderer.ReactTestRenderer;
  const render = (limitReason?: string) => (
    <PerfPanel
      performance={{framegen: {limitReason, multiplier: limitReason ? 1 : 2}}}
    />
  );
  await act(async () => {
    panel = renderer.create(render('processing'));
  });
  try {
    const text = () => JSON.stringify(panel.toJSON());
    expect(text()).toContain('LsfgSlow');
    expect(text()).toContain('LsfgTryLower');
    act(() => panel.update(render('queue')));
    expect(text()).toContain('LsfgQueue');
    act(() =>
      panel.update(
        <PerfPanel
          performance={{
            framegen: {limitReason: 'skipping', detectedFps: 60, multiplier: 2},
          }}
        />,
      ),
    );
    expect(text()).toContain('LsfgSkipping');
    expect(text()).toContain('LsfgTryPerformance');
    expect(text()).not.toContain('LsfgQueue');
    expect(text()).not.toContain('2× → 1×');
    act(() => panel.update(render('refresh')));
    expect(text()).not.toContain('LsfgRefresh');
    mockMultiplier = 0;
    act(() => panel.update(render('refresh')));
    expect(text()).toContain('LsfgRefresh');
    expect(text()).not.toContain('LsfgTryLower');
    act(() => panel.update(render()));
    expect(text()).not.toContain('LsfgRefresh');
  } finally {
    act(() => panel.unmount());
  }
});

test('respects per-metric toggles in compact pill overlay', async () => {
  mockPerfItems = {
    resolution: false,
    playtime: false,
    rtt: true,
    jit: false,
    fps: true,
    framegen: false,
    fd: false,
    pl: false,
    bitrate: false,
    dt: false,
    battery: false,
  };
  let panel!: renderer.ReactTestRenderer;
  await act(async () => {
    panel = renderer.create(
      <PerfPanel
        performance={{
          fps: 60,
          rtt: '42ms',
          jit: '1ms',
          br: '12 Mbps',
          decode: '4ms',
          framegen: {
            kernel: 'LSFG Vulkan',
            multiplier: 2,
            rawFps: 30,
            generatedFps: 30,
            totalFps: 60,
          },
        }}
      />,
    );
  });
  try {
    const json = panel.toJSON() as any;
    const text = JSON.stringify(json);
    expect(text).toContain('FPS: 60.0 (30.0+30.0)');
    expect(text).toContain('RTT: 42ms');
    expect(text).not.toContain('LSFG Vulkan');
    expect(text).not.toContain('JIT');
    expect(text).not.toContain('Bitrate');
    expect(text).not.toContain('DT');
  } finally {
    act(() => panel.unmount());
  }
});
