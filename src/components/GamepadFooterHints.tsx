import React, {useContext, useMemo} from 'react';
import {
  StyleSheet,
  View,
  Text,
  Platform,
  useWindowDimensions,
} from 'react-native';
import {Icon, useTheme} from 'react-native-paper';
import {SafeAreaInsetsContext} from 'react-native-safe-area-context';
import Svg, {Defs, LinearGradient, Rect, Stop} from 'react-native-svg';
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
  leftOffset?: number;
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
    icon?: string;
    shape: 'circle' | 'square';
  }
> = {
  A: {shape: 'circle'},
  B: {shape: 'circle'},
  X: {shape: 'circle'},
  Y: {shape: 'circle'},
  DPAD: {icon: 'arrow-all', shape: 'square'},
  LB: {shape: 'square'},
  RB: {shape: 'square'},
  LT: {shape: 'square'},
  RT: {shape: 'square'},
  L1: {shape: 'square'},
  R1: {shape: 'square'},
  MENU: {icon: 'menu', shape: 'circle'},
};

let gradientIdSeq = 0;

const GamepadFooterHints: React.FC<GamepadFooterHintsProps> = ({
  visible = true,
  inline = false,
  hints,
  forceDark = false,
  bottomOffset,
  leftOffset = 0,
}) => {
  const theme = useTheme();
  const isLight = !forceDark && theme.dark === false;
  const controllerType = useControllerType();
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const isTV = Platform.isTV;
  const {width, height} = useWindowDimensions();
  const isLandscape = width > height;
  const gradientId = useMemo(() => `gfh_strip_${++gradientIdSeq}`, []);

  if (!visible || !hints || hints.length === 0) {
    return null;
  }

  const badgeBg = isLight
    ? 'rgba(17, 24, 39, 0.10)'
    : 'rgba(255, 255, 255, 0.15)';
  const badgeBorder = isLight
    ? 'rgba(17, 24, 39, 0.18)'
    : 'rgba(255, 255, 255, 0.24)';
  const badgeTextColor = isLight ? '#111827' : 'rgba(245, 245, 245, 0.94)';
  const labelColor = isLight
    ? 'rgba(17, 24, 39, 0.88)'
    : 'rgba(235, 238, 242, 0.88)';
  const scrimRgb = isLight ? '#F4F6F9' : '#0A0C12';

  const items = hints.map((hint, index) => {
    const cfg = BUTTON_CONFIG[hint.button] || {shape: 'circle'};
    const displayBtn =
      controllerType === 'playstation'
        ? PS_LABEL_MAP[hint.button] || hint.button
        : hint.button;
    const isWideBadge = !cfg.icon && displayBtn.length > 1;

    return (
      <View
        key={`${hint.button}_${index}`}
        style={[styles.hintRow, isTV && styles.hintRowTV]}>
        <View
          style={[
            styles.badge,
            isTV && styles.badgeTV,
            isWideBadge && (isTV ? styles.badgeWideTV : styles.badgeWide),
            cfg.shape === 'circle'
              ? isTV
                ? styles.badgeCircleTV
                : styles.badgeCircle
              : styles.badgeSquare,
            {backgroundColor: badgeBg, borderColor: badgeBorder},
          ]}>
          {cfg.icon ? (
            <Icon
              source={cfg.icon}
              size={isTV ? 11 : 10}
              color={badgeTextColor}
            />
          ) : (
            <Text
              style={[
                styles.badgeText,
                isTV && styles.badgeTextTV,
                {color: badgeTextColor},
              ]}>
              {displayBtn}
            </Text>
          )}
        </View>
        <Text
          style={[
            styles.hintLabel,
            isTV && styles.hintLabelTV,
            {color: labelColor},
          ]}
          numberOfLines={1}>
          {hint.label}
        </Text>
      </View>
    );
  });

  if (inline) {
    return (
      <View
        pointerEvents="none"
        style={[styles.inlineRow, isTV && styles.inlineRowTV]}>
        {items}
      </View>
    );
  }

  const hasBottomOffset = typeof bottomOffset === 'number';
  const resolvedBottom = hasBottomOffset
    ? bottomOffset
    : isTV
    ? Math.max(insets.bottom, 12)
    : isLandscape
    ? 10
    : Math.max(insets.bottom, 8);
  const resolvedPaddingRight = isTV
    ? Math.max(insets.right, 22)
    : Math.max(insets.right, 14);
  const availableMaxWidth = Math.max(180, width - leftOffset);

  return (
    <View
      pointerEvents="none"
      style={[
        styles.stripOverlay,
        {
          bottom: resolvedBottom,
          maxWidth: availableMaxWidth,
        },
      ]}>
      <View
        style={[
          styles.stripContent,
          {
            paddingTop: isTV ? 5 : 4,
            paddingBottom: isTV ? 5 : 4,
            paddingLeft: isTV ? 28 : isLandscape ? 24 : 18,
            paddingRight: resolvedPaddingRight,
          },
        ]}>
        <View
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          renderToHardwareTextureAndroid={true}>
          <Svg
            width="100%"
            height="100%"
            preserveAspectRatio="none"
            viewBox="0 0 100 100">
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0%" stopColor={scrimRgb} stopOpacity="0" />
                <Stop
                  offset="14%"
                  stopColor={scrimRgb}
                  stopOpacity={isLight ? '0.78' : '0.72'}
                />
                <Stop
                  offset="100%"
                  stopColor={scrimRgb}
                  stopOpacity={isLight ? '0.88' : '0.82'}
                />
              </LinearGradient>
            </Defs>
            <Rect
              x="0"
              y="0"
              width="100"
              height="100"
              fill={`url(#${gradientId})`}
            />
          </Svg>
        </View>
        <View
          style={[
            styles.stripRow,
            !isLandscape && !isTV && styles.stripRowPortrait,
            isTV && styles.stripRowTV,
          ]}>
          {items}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  stripOverlay: {
    position: 'absolute',
    right: 0,
    zIndex: 9999,
    alignItems: 'flex-end',
  },
  stripContent: {
    position: 'relative',
  },
  stripRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    gap: 11,
  },
  stripRowPortrait: {
    gap: 8,
  },
  stripRowTV: {
    gap: 14,
  },
  inlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    columnGap: 11,
    rowGap: 4,
    paddingVertical: 4,
  },
  inlineRowTV: {
    columnGap: 14,
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: 5,
  },
  hintRowTV: {
    gap: 6,
  },
  badge: {
    minWidth: 15,
    height: 15,
    paddingHorizontal: 3,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeTV: {
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
  },
  badgeWide: {
    minWidth: 21,
    paddingHorizontal: 4,
  },
  badgeWideTV: {
    minWidth: 24,
    paddingHorizontal: 5,
  },
  badgeCircle: {
    borderRadius: 8,
  },
  badgeCircleTV: {
    borderRadius: 9,
  },
  badgeSquare: {
    borderRadius: 4,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '700',
    includeFontPadding: false,
    lineHeight: 13,
    textAlign: 'center',
  },
  badgeTextTV: {
    fontSize: 10,
    lineHeight: 15,
  },
  hintLabel: {
    fontSize: 10.5,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  hintLabelTV: {
    fontSize: 12,
  },
});

export default React.memo(GamepadFooterHints);
