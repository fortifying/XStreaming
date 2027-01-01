import React from 'react';
import {
  DeviceEventEmitter,
  NativeModules,
  StyleSheet,
  View,
} from 'react-native';
import {Text} from 'react-native-paper';
import {useTranslation} from 'react-i18next';
import {isWfgBackend} from '../common/frameGenBackend';
import {frameGenQualityKey} from '../common/frameGenQuality';
import {normalizePerformanceItems} from '../common/performancePanel';
import {formatStreamResolution} from '../common/streamDimensions';
import {getSettings, SETTINGS_CHANGED_EVENT} from '../store/settingStore';
import {getXcloudRegionFlag} from '../common/settings/xcloud';

const {BatteryModule} = NativeModules;

type Props = {
  performance: any;
  streamType?: string;
  onClose?: () => void;
};

const PerfPanel: React.FC<Props> = ({
  performance = {},
  streamType,
}) => {
  const {t} = useTranslation();
  const [settingsVersion, setSettingsVersion] = React.useState(0);
  const [battery, setBattery] = React.useState(100);
  const batteryInterval = React.useRef<any>(null);

  React.useEffect(() => {
    const sub = DeviceEventEmitter?.addListener?.(SETTINGS_CHANGED_EVENT, () => {
      setSettingsVersion(v => v + 1);
    });
    return () => {
      sub?.remove?.();
    };
  }, []);

  void settingsVersion;
  const settings = getSettings();
  const perfItems = normalizePerformanceItems(settings.performance_items);
  const showBattery = perfItems.battery;

  const xcloudRegionFlag =
    streamType === 'cloud' ? getXcloudRegionFlag(settings.force_region_ip) : '';
  const rttLabel = `${t('RTT')}${
    xcloudRegionFlag ? `(${xcloudRegionFlag})` : ''
  }`;
  const framegen = performance.framegen;
  const hasFrameGenFps =
    framegen &&
    (framegen.rawFps !== undefined ||
      framegen.generatedFps !== undefined ||
      framegen.totalFps !== undefined);
  const rawFramegenFps = Number(framegen?.rawFps);
  const generatedFramegenFps = Number(framegen?.generatedFps);
  const totalFramegenFps = Number(framegen?.totalFps);
  const isWfgFramegen = isWfgBackend(framegen?.backend);
  const requestedFactor = settings.framegen_multiplier;
  const selectedFactor = framegen?.multiplier;
  const targetFactor = requestedFactor || selectedFactor;
  const postedFactor = framegen?.postedMultiplier;
  const displayHz = Math.round(framegen?.displayHz);
  const refreshText =
    displayHz > 0 && Number.isFinite(displayHz) ? ` · ${displayHz} Hz` : '';
  const inputFps = settings.stream_fps || framegen?.detectedFps;
  const canReduceFlow =
    settings.framegen_model === 0 &&
    settings.framegen_quality > 0 &&
    (settings.stream_fps === 60 || framegen?.detectedFps === 60);
  const limitHint =
    !isWfgFramegen &&
    !framegen?.failureReason &&
    (framegen?.limitReason === 'processing'
      ? t('LsfgSlow')
      : framegen?.limitReason === 'queue'
      ? t('LsfgQueue')
      : framegen?.limitReason === 'skipping'
      ? t('LsfgSkipping')
      : framegen?.limitReason === 'refresh' &&
        requestedFactor === 0 &&
        selectedFactor === 1 &&
        !(displayHz >= inputFps * 2 && inputFps > 0)
      ? t('LsfgRefresh')
      : '');
  const lsfgFactor =
    Number.isFinite(postedFactor) && postedFactor < targetFactor
      ? `${targetFactor}× → ${t('LsfgPosted')} ${postedFactor.toFixed(1)}×`
      : requestedFactor && requestedFactor !== selectedFactor
      ? `${requestedFactor}× → ${selectedFactor}×`
      : `${selectedFactor}×`;
  const framegenModeText = isWfgFramegen
    ? `${t(
        framegen.backend === 'wfg_fast'
          ? 'FrameGenBackendWfgFast'
          : 'FrameGenBackendWfgBalance',
      )} · 2×`
    : framegen?.multiplier > 0
    ? `${framegen?.kernel || 'LSFG'} ${lsfgFactor}${refreshText}`
    : '';
  const framegenDetailText = [
    framegenModeText,
    !isWfgFramegen && framegen?.multiplier > 1
      ? t(frameGenQualityKey(settings.framegen_quality))
      : '',
    framegen?.auto
      ? `${t('Auto')} ${framegen.detectedFps || '…'} FPS`
      : isWfgFramegen && framegen.inputFps
      ? `${framegen.inputFps} FPS`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const formatFps = (fps: number) =>
    Number.isFinite(fps) && fps >= 0 ? fps.toFixed(1) : '-1';
  const fpsText =
    hasFrameGenFps && Number.isFinite(totalFramegenFps) && totalFramegenFps >= 0
      ? perfItems.framegen
        ? `${t('FPS')}: ${formatFps(totalFramegenFps)} (${formatFps(
            rawFramegenFps,
          )}+${formatFps(generatedFramegenFps)})`
        : `${t('FPS')}: ${formatFps(totalFramegenFps)}`
      : isWfgFramegen
      ? `${t('FPS')}: …`
      : `${t('FPS')}: ${performance.fps || '-1'}`;

  React.useEffect(() => {
    if (!showBattery || !BatteryModule?.getBatteryLevel) {
      return;
    }
    const getBattery = () => {
      BatteryModule.getBatteryLevel()
        .then((level: any) => {
          if (level) {
            setBattery(Number(level));
          } else {
            setBattery(-1);
          }
        })
        .catch((e: any) => {
          console.log(e);
        });
    };
    getBattery();

    batteryInterval.current = setInterval(getBattery, 2 * 60 * 1000);

    return () => {
      batteryInterval.current && clearInterval(batteryInterval.current);
      batteryInterval.current = null;
    };
  }, [showBattery]);

  const renderBattery = (level: number) => {
    if (level < 20) {
      return `🪫 ${level}%`;
    }
    return `🔋 ${level}%`;
  };

  const resolutionText = formatStreamResolution(
    settings.resolution,
    performance.resolution,
    performance.fsrOutput,
    settings.render_engine === 'web' && settings.fsr,
  );

  const metricEntries: {key: string; text: string}[] = [];
  if (perfItems.resolution) {
    metricEntries.push({key: 'resolution', text: resolutionText || '-1'});
  }
  if (perfItems.playtime && performance.playtimeFormatted) {
    metricEntries.push({
      key: 'playtime',
      text: `⏱️ ${performance.playtimeFormatted}`,
    });
  }
  if (perfItems.rtt) {
    metricEntries.push({
      key: 'rtt',
      text: `${rttLabel}: ${performance.rtt || '-1'}`,
    });
  }
  if (perfItems.jit) {
    metricEntries.push({
      key: 'jit',
      text: `${t('JIT')}: ${performance.jit || '-1'}`,
    });
  }
  if (perfItems.fps) {
    metricEntries.push({
      key: 'fps',
      text:
        perfItems.framegen && framegenDetailText
          ? `${fpsText} · ${framegenDetailText}`
          : fpsText,
    });
  } else if (perfItems.framegen && framegenDetailText) {
    metricEntries.push({key: 'framegen', text: framegenDetailText});
  }
  if (perfItems.fd) {
    metricEntries.push({
      key: 'fd',
      text: `${t('FD')}: ${performance.fl || '-1'}`,
    });
  }
  if (perfItems.pl) {
    metricEntries.push({
      key: 'pl',
      text: `${t('PL')}: ${performance.pl || '-1'}`,
    });
  }
  if (perfItems.bitrate) {
    metricEntries.push({
      key: 'bitrate',
      text: `${t('Bitrate')}: ${performance.br || '-1'}`,
    });
  }
  if (perfItems.dt) {
    metricEntries.push({
      key: 'dt',
      text: `${t('DT')}: ${performance.decode || '-1'}`,
    });
  }
  if (showBattery && battery > -1) {
    metricEntries.push({key: 'battery', text: renderBattery(battery)});
  }

  const hasAlerts = !!limitHint || !!framegen?.failureReason;
  if (metricEntries.length === 0 && !hasAlerts) {
    return null;
  }

  const opacity = settings.performance_opacity || 0.7;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.container, {opacity}]}>
      {metricEntries.length > 0 && (
        <View pointerEvents="none" style={styles.pillWrapper}>
          {metricEntries.map((entry, idx) => (
            <React.Fragment key={entry.key}>
              {idx > 0 && <Text style={styles.pillSep}>·</Text>}
              <Text style={styles.pillText}>{entry.text}</Text>
            </React.Fragment>
          ))}
        </View>
      )}
      {!!limitHint && (
        <Text style={styles.failure}>
          {limitHint}
          {framegen.limitReason !== 'refresh' &&
            (canReduceFlow ? t('LsfgTryPerformance') : t('LsfgTryLower'))}
        </Text>
      )}
      {!!framegen?.failureReason && (
        <Text selectable style={styles.failure}>
          {t('FrameGenFallback')} · {framegen.failureReason}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 1,
    left: 8,
    right: 8,
    alignItems: 'center',
    zIndex: 5,
  },
  pillWrapper: {
    maxWidth: '100%',
    backgroundColor: 'rgba(12, 15, 22, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    columnGap: 5,
    rowGap: 1,
  },
  pillText: {
    fontSize: 9.5,
    lineHeight: 13,
    fontWeight: '600',
    color: '#F3F4F6',
    fontVariant: ['tabular-nums'],
  },
  pillSep: {
    fontSize: 9.5,
    lineHeight: 13,
    color: 'rgba(255, 255, 255, 0.32)',
  },
  failure: {
    alignSelf: 'center',
    maxWidth: '98%',
    marginTop: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    fontSize: 11,
    color: '#ffda90',
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
  },
});

export default PerfPanel;
