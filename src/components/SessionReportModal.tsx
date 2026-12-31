import React from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {Icon, Modal, Portal, useTheme} from 'react-native-paper';
import {useTranslation} from 'react-i18next';
import {SessionReportData} from '../utils/sessionStatsTracker';
import {
  useGamepadActiveState,
  useGamepadNavigation,
} from '../utils/useGamepadNavigation';

export interface SessionReportModalProps {
  visible: boolean;
  report: SessionReportData | null;
  onDismiss: () => void;
  onDone: (dontShowAgain: boolean) => void;
}

function withAlpha(color: string, alpha: number): string {
  if (!color) {
    return `rgba(128, 128, 128, ${alpha})`;
  }
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map(ch => ch + ch)
        .join('');
    }
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
      }
    }
  }
  const rgbMatch = trimmed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${alpha})`;
  }
  return trimmed;
}

const stripTrailingColon = (label: string) => label.replace(/:\s*$/, '').trim();

const SessionReportModal: React.FC<SessionReportModalProps> = ({
  visible,
  report,
  onDismiss,
  onDone,
}) => {
  const {t} = useTranslation();
  const theme = useTheme();
  const isLight = !theme.dark;
  const {width: screenWidth, height: screenHeight} = useWindowDimensions();
  const [dontShowAgain, setDontShowAgain] = React.useState(false);
  const [isGamepadActive] = useGamepadActiveState();
  const [focusedBtn, setFocusedBtn] = React.useState<'done' | 'checkbox'>(
    'done',
  );

  React.useEffect(() => {
    if (visible) {
      setDontShowAgain(false);
      setFocusedBtn('done');
    }
  }, [visible]);

  useGamepadNavigation({
    enabled: visible && !!report,
    priority: 30,
    onUp: () => setFocusedBtn('checkbox'),
    onDown: () => setFocusedBtn('done'),
    onLeft: () => setFocusedBtn('checkbox'),
    onRight: () => setFocusedBtn('done'),
    onSelect: () => {
      if (focusedBtn === 'checkbox') {
        setDontShowAgain(prev => !prev);
      } else {
        onDone(dontShowAgain);
      }
    },
    onBack: onDismiss,
  });

  const primaryColor = theme.colors.primary;
  const onPrimary = theme.colors.onPrimary || '#FFFFFF';
  const modalBg = isLight
    ? theme.colors.surface
    : theme.colors.elevation?.level2 || theme.colors.surface;
  const subSurface = isLight
    ? theme.colors.elevation?.level1 || '#F3F4F6'
    : theme.colors.elevation?.level3 || theme.colors.surfaceVariant;
  const textPrimary = theme.colors.onSurface;
  const textMuted = theme.colors.onSurfaceVariant;
  const borderColor = withAlpha(textPrimary, isLight ? 0.1 : 0.08);

  if (!report) {
    return null;
  }

  const isWideScreen =
    Platform.isTV || (screenWidth > screenHeight && screenWidth >= 560);
  const modalWidth = isWideScreen
    ? Math.min(540, screenWidth - 40)
    : Math.min(344, screenWidth - 28);
  const maxModalHeight = Math.max(240, screenHeight - 32);

  const getSemanticColor = (status: 'good' | 'warn' | 'bad') => {
    if (status === 'good') {
      return isLight ? '#15803D' : '#4ADE80';
    }
    if (status === 'warn') {
      return isLight ? '#B45309' : '#FBBF24';
    }
    return isLight ? '#B91C1C' : '#F87171';
  };

  const latencyStatus: 'good' | 'warn' | 'bad' =
    report.latencyAvg <= 40 ? 'good' : report.latencyAvg <= 75 ? 'warn' : 'bad';
  const packetLossStatus: 'good' | 'warn' | 'bad' =
    report.packetLossAvg <= 0.5
      ? 'good'
      : report.packetLossAvg <= 2
      ? 'warn'
      : 'bad';
  const jitterStatus: 'good' | 'warn' | 'bad' =
    report.jitterAvg > 15 ? 'bad' : report.jitterAvg > 6 ? 'warn' : 'good';
  const scoreClamped = Math.max(0, Math.min(100, Math.round(report.score)));
  const qualityStatus: 'good' | 'warn' | 'bad' =
    scoreClamped >= 75 ? 'good' : scoreClamped >= 50 ? 'warn' : 'bad';

  const latencyColor = getSemanticColor(latencyStatus);
  const packetLossColor = getSemanticColor(packetLossStatus);
  const jitterColor = getSemanticColor(jitterStatus);
  const qualityColor = getSemanticColor(qualityStatus);

  const peakWord = stripTrailingColon(
    t('Peak:', {nsSeparator: false, defaultValue: 'Peak'}),
  );
  const jitterLabel =
    jitterStatus === 'bad'
      ? t('HIGH')
      : jitterStatus === 'warn'
      ? t('MODERATE')
      : t('MINIMAL');
  const packetLossLabel =
    packetLossStatus === 'good'
      ? t('STABLE')
      : packetLossStatus === 'warn'
      ? t('MODERATE')
      : t('HIGH');

  const cleanVideoProfile = (report.videoProfile || '')
    .replace(/\/VIDEO\//i, '/ ')
    .replace(/-4D/i, '')
    .replace(/H\.264/i, 'H264');

  const durationText = report.durationFormatted || '0:00';

  const tiles = [
    {
      label: t('Latency', {defaultValue: 'Latency'}),
      value: `${report.latencyAvg} ms`,
      meta:
        report.latencyPeak > 0
          ? `${peakWord} ${report.latencyPeak} ms`
          : undefined,
      color: latencyColor,
    },
    {
      label: t('Packet loss', {defaultValue: 'Packet loss'}),
      value: `${report.packetLossAvg.toFixed(2)}%`,
      meta: packetLossLabel,
      color: packetLossColor,
    },
    {
      label: t('Frame rate', {defaultValue: 'Frame rate'}),
      value: `${report.fpsAvg.toFixed(1)} FPS`,
      meta: `${t('Decode', {defaultValue: 'Decode'})} ${report.decodeAvg.toFixed(
        1,
      )} ms`,
      color: textPrimary,
    },
    {
      label: t('Jitter', {defaultValue: 'Jitter'}),
      value: `${report.jitterAvg} ms`,
      meta: jitterLabel,
      color: jitterColor,
    },
    {
      label: t('Bitrate', {defaultValue: 'Bitrate'}),
      value: `${report.bitrateAvg} Mbps`,
      meta:
        report.bitratePeak > 0
          ? `${peakWord} ${report.bitratePeak} Mbps`
          : undefined,
      color: textPrimary,
    },
    {
      label: t('Data received', {defaultValue: 'Data'}),
      value: report.totalDownloadFormatted,
      meta: `${t('Send', {defaultValue: 'Send'})} ${
        report.totalUploadFormatted
      }`,
      color: textPrimary,
    },
  ];

  const showHints = isGamepadActive || Platform.isTV;

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        contentContainerStyle={[
          styles.modalContainer,
          {
            width: modalWidth,
            maxHeight: maxModalHeight,
            backgroundColor: modalBg,
            borderColor,
          },
        ]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            isWideScreen && styles.scrollContentWide,
          ]}>
          {/* Compact Header Row */}
          <View style={styles.headerRow}>
            <View
              style={[
                styles.posterWrap,
                {
                  borderColor,
                  backgroundColor: withAlpha(textMuted, 0.12),
                },
              ]}>
              {report.gamePoster ? (
                <Image
                  source={{uri: report.gamePoster, cache: 'force-cache'}}
                  style={styles.posterImg}
                  resizeMode="cover"
                />
              ) : (
                <Icon
                  source="controller-classic-outline"
                  size={18}
                  color={textMuted}
                />
              )}
            </View>

            <View style={styles.headerInfo}>
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[styles.gameTitle, {color: textPrimary}]}>
                {report.gameTitle}
              </Text>
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[styles.qualityLine, {color: qualityColor}]}>
                {t(report.qualityText)}
              </Text>
            </View>

            <View style={styles.scoreCol}>
              <Text style={[styles.scoreValue, {color: qualityColor}]}>
                {scoreClamped}
              </Text>
              <Text style={[styles.scoreMax, {color: textMuted}]}>/100</Text>
            </View>
          </View>

          {/* Compact Metric Grid (2x3 portrait, 3x2 landscape) */}
          <View style={styles.gridWrap}>
            {tiles.map(tile => (
              <View
                key={tile.label}
                style={[
                  styles.tile,
                  isWideScreen ? styles.tileThird : styles.tileHalf,
                  {backgroundColor: subSurface, borderColor},
                ]}>
                <Text
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  adjustsFontSizeToFit={true}
                  minimumFontScale={0.84}
                  style={[styles.tileLabel, {color: textMuted}]}>
                  {tile.label}
                </Text>
                <Text
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  adjustsFontSizeToFit={true}
                  minimumFontScale={0.84}
                  style={[styles.tileValue, {color: tile.color}]}>
                  {tile.value}
                </Text>
                {tile.meta ? (
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    adjustsFontSizeToFit={true}
                    minimumFontScale={0.84}
                    style={[styles.tileMeta, {color: textMuted}]}>
                    {tile.meta}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>

          {/* Compact Network & Total Playtime Strip */}
          <View
            style={[
              styles.metaStrip,
              {backgroundColor: subSurface, borderColor},
            ]}>
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[styles.metaStripText, {color: textMuted}]}>
              {report.networkType || 'Wi-Fi'}
            </Text>
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[styles.metaStripText, {color: textMuted}]}>
              {cleanVideoProfile || '-'}
            </Text>
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[
                styles.metaStripText,
                {
                  color: report.endedDuringAd
                    ? getSemanticColor('warn')
                    : textPrimary,
                },
              ]}>
              {report.endedDuringAd
                ? t('Ad in progress', {defaultValue: 'Ad in progress'})
                : `${t('Playtime', {defaultValue: 'Playtime'})} ${durationText}`}
            </Text>
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <Pressable
              focusable={true}
              accessibilityRole="checkbox"
              accessibilityState={{checked: dontShowAgain}}
              onPress={() => setDontShowAgain(prev => !prev)}
              style={({pressed}) => [
                styles.checkboxRow,
                showHints &&
                  focusedBtn === 'checkbox' && {
                    backgroundColor: withAlpha(
                      primaryColor,
                      isLight ? 0.1 : 0.16,
                    ),
                  },
                pressed && styles.pressed,
              ]}>
              <View
                style={[
                  styles.checkboxBox,
                  {
                    borderColor: dontShowAgain
                      ? primaryColor
                      : withAlpha(textMuted, 0.7),
                    backgroundColor: dontShowAgain
                      ? primaryColor
                      : 'transparent',
                  },
                ]}>
                {dontShowAgain && (
                  <Icon source="check" size={11} color={onPrimary} />
                )}
              </View>
              <Text
                numberOfLines={2}
                ellipsizeMode="tail"
                style={[styles.checkboxLabel, {color: textMuted}]}>
                {t("Don't show this again")}
              </Text>
            </Pressable>

            <View style={styles.footerRight}>
              {showHints && isWideScreen && (
                <View style={styles.hintsRow}>
                  <View style={styles.hintItem}>
                    <View
                      style={[
                        styles.hintBadge,
                        {backgroundColor: isLight ? '#181B22' : '#F5F5F5'},
                      ]}>
                      <Text
                        style={[
                          styles.hintBadgeText,
                          {color: isLight ? '#FFFFFF' : '#0E1117'},
                        ]}>
                        A
                      </Text>
                    </View>
                    <Text style={[styles.hintLabel, {color: textMuted}]}>
                      {focusedBtn === 'checkbox'
                        ? t('Toggle', {defaultValue: 'Toggle'})
                        : t('Done')}
                    </Text>
                  </View>
                  <View style={styles.hintItem}>
                    <View
                      style={[
                        styles.hintBadge,
                        {backgroundColor: isLight ? '#181B22' : '#F5F5F5'},
                      ]}>
                      <Text
                        style={[
                          styles.hintBadgeText,
                          {color: isLight ? '#FFFFFF' : '#0E1117'},
                        ]}>
                        B
                      </Text>
                    </View>
                    <Text style={[styles.hintLabel, {color: textMuted}]}>
                      {t('Close')}
                    </Text>
                  </View>
                </View>
              )}

              <Pressable
                focusable={true}
                accessibilityRole="button"
                onPress={() => onDone(dontShowAgain)}
                style={({pressed}) => [
                  styles.doneButton,
                  {
                    backgroundColor: primaryColor,
                    borderColor:
                      showHints && focusedBtn === 'done'
                        ? isLight
                          ? '#111827'
                          : '#FFFFFF'
                        : 'transparent',
                  },
                  pressed && styles.pressed,
                ]}>
                <Text
                  numberOfLines={1}
                  style={[styles.doneButtonText, {color: onPrimary}]}>
                  {t('Done')}
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </Modal>
    </Portal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    alignSelf: 'center',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  scrollContent: {
    padding: 14,
    gap: 8,
  },
  scrollContentWide: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  posterWrap: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  posterImg: {
    width: 34,
    height: 34,
  },
  headerInfo: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  gameTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  qualityLine: {
    fontSize: 11,
    fontWeight: '500',
  },
  scoreCol: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 1,
    paddingLeft: 6,
    flexShrink: 0,
  },
  scoreValue: {
    fontSize: 20,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  scoreMax: {
    fontSize: 11,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tile: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 1,
    minWidth: 0,
  },
  tileHalf: {
    width: '48.8%',
    flexGrow: 1,
  },
  tileThird: {
    width: '31.9%',
    flexGrow: 1,
  },
  tileLabel: {
    fontSize: 11,
    fontWeight: '400',
  },
  tileValue: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  tileMeta: {
    fontSize: 10,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  metaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    columnGap: 10,
    rowGap: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  metaStripText: {
    fontSize: 11,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 2,
  },
  checkboxRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    paddingHorizontal: 6,
    marginLeft: -6,
    borderRadius: 8,
  },
  checkboxBox: {
    width: 15,
    height: 15,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 15,
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 0,
  },
  hintsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hintItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  hintBadge: {
    width: 15,
    height: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    includeFontPadding: false,
  },
  hintLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  doneButton: {
    height: 34,
    minWidth: 78,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  doneButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.85,
  },
});

export default SessionReportModal;
