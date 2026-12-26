import React from 'react';
import {
  StyleSheet,
  View,
  Text,
  useWindowDimensions,
  Platform,
} from 'react-native';
import {Icon, useTheme} from 'react-native-paper';
import {useControllerType} from '../utils/useGamepadNavigation';

export interface GamepadHintItem {
  button:
    | 'A'
    | 'B'
    | 'X'
    | 'Y'
    | 'DPAD'
    | 'LB'
    | 'RB'
    | 'LT'
    | 'RT'
    | 'L1'
    | 'R1'
    | 'MENU';
  label: string;
}

export interface GamepadFooterHintsProps {
  visible?: boolean;
  inline?: boolean;
  hints: GamepadHintItem[];
  forceDark?: boolean;
  bottomOffset?: number;
}

const PS_LABEL_MAP: Record<string, string> = {
  A: '✕',
  B: '○',
  X: '□',
  Y: '△',
  LB: 'L1',
  RB: 'R1',
  LT: 'L2',
  RT: 'R2',
};

const BUTTON_CONFIG: Record<
  string,
  {
    bg: string;
    text: string;
    icon?: string;
    shape?: 'circle' | 'square';
    solid?: boolean;
  }
> = {
  A: {bg: '#F5F5F5', text: '#0E1117', shape: 'circle', solid: true},
  B: {bg: '#F5F5F5', text: '#0E1117', shape: 'circle', solid: true},
  X: {bg: '#F5F5F5', text: '#0E1117', shape: 'circle', solid: true},
  Y: {bg: '#F5F5F5', text: '#0E1117', shape: 'circle', solid: true},
  DPAD: {bg: 'rgba(255, 255, 255, 0.16)', text: '#F5F5F5', icon: 'arrow-all', shape: 'square'},
  LB: {bg: 'rgba(255, 255, 255, 0.16)', text: '#F5F5F5', shape: 'square'},
  RB: {bg: 'rgba(255, 255, 255, 0.16)', text: '#F5F5F5', shape: 'square'},
  LT: {bg: 'rgba(255, 255, 255, 0.16)', text: '#F5F5F5', shape: 'square'},
  RT: {bg: 'rgba(255, 255, 255, 0.16)', text: '#F5F5F5', shape: 'square'},
  L1: {bg: 'rgba(255, 255, 255, 0.16)', text: '#F5F5F5', shape: 'square'},
  R1: {bg: 'rgba(255, 255, 255, 0.16)', text: '#F5F5F5', shape: 'square'},
  MENU: {bg: '#F5F5F5', text: '#0E1117', icon: 'menu', shape: 'circle', solid: true},
};

const GamepadFooterHints: React.FC<GamepadFooterHintsProps> = ({
  visible = true,
  inline = false,
  hints,
  forceDark = false,
  bottomOffset,
}) => {
  const theme = useTheme();
  const isLight = !forceDark && theme.dark === false;
  const controllerType = useControllerType();
  const {width, height} = useWindowDimensions();
  const isLandscape = width > height;

  if (!visible || !hints || hints.length === 0) {
    return null;
  }

  return (
    <View
      pointerEvents="none"
      style={inline ? undefined : [
        styles.overlayWrapper,
        Platform.isTV
          ? styles.overlayTV
          : isLandscape
          ? styles.overlayLandscape
          : styles.overlayPortrait,
        typeof bottomOffset === 'number' ? {bottom: bottomOffset} : null,
      ]}>
      <View
        style={[
          styles.verticalCard,
          isLandscape && styles.horizontalCard,
          isLight ? styles.verticalCardLight : styles.verticalCardDark,
        ]}>
        {hints.map((hint, index) => {
          const cfg = BUTTON_CONFIG[hint.button] || {
            bg: 'rgba(255, 255, 255, 0.2)',
            text: '#FFFFFF',
            shape: 'circle',
          };
          const isSolidBadge = cfg.solid === true || cfg.shape === 'circle';
          const badgeBg = isLight
            ? isSolidBadge
              ? '#181B22'
              : 'rgba(0, 0, 0, 0.10)'
            : cfg.bg;
          const badgeTextColor = isLight
            ? isSolidBadge
              ? '#FFFFFF'
              : '#1F2937'
            : cfg.text;
          const displayBtn =
            controllerType === 'playstation'
              ? PS_LABEL_MAP[hint.button] || hint.button
              : hint.button;
          const isWideBadge = !cfg.icon && displayBtn.length > 1;

          return (
            <View key={`${hint.button}_${index}`} style={styles.hintRow}>
              <View
                style={[
                  styles.badge,
                  isWideBadge && styles.badgeWide,
                  cfg.shape === 'circle' ? styles.badgeCircle : styles.badgeSquare,
                  {backgroundColor: badgeBg},
                ]}>
                {cfg.icon ? (
                  <Icon
                    source={cfg.icon}
                    size={13}
                    color={badgeTextColor}
                  />
                ) : (
                  <Text
                    style={[
                      styles.badgeText,
                      {color: badgeTextColor},
                    ]}>
                    {displayBtn}
                  </Text>
                )}
              </View>
              <Text
                style={[
                  styles.hintLabel,
                  isLight ? styles.hintLabelLight : styles.hintLabelDark,
                ]}
                numberOfLines={1}>
                {hint.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlayWrapper: {
    position: 'absolute',
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    zIndex: 9999,
  },
  overlayPortrait: {
    bottom: 20,
    right: 14,
  },
  overlayLandscape: {
    bottom: 8,
    right: 14,
  },
  overlayTV: {
    bottom: 24,
    right: 28,
  },
  verticalCard: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
    gap: 7,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 10,
  },
  horizontalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    paddingVertical: 5,
    paddingHorizontal: 10,
    gap: 12,
  },
  verticalCardDark: {
    backgroundColor: 'rgba(17, 19, 32, 0.90)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  verticalCardLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderColor: 'rgba(0, 0, 0, 0.08)',
    shadowOpacity: 0.15,
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeWide: {
    minWidth: 24,
    paddingHorizontal: 5,
  },
  badgeCircle: {
    borderRadius: 9,
  },
  badgeSquare: {
    borderRadius: 5,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    includeFontPadding: false,
    lineHeight: 18,
    textAlign: 'center',
  },
  hintLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  hintLabelDark: {
    color: '#F3F4F6',
  },
  hintLabelLight: {
    color: '#1F2937',
  },
});

export default React.memo(GamepadFooterHints);
