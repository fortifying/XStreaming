import React, {useCallback, useState} from 'react';
import {
  LayoutChangeEvent,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import {normalizeHexColor, shiftColor} from '../utils/themeColor';

type Props = {
  isLight: boolean;
  primaryColor?: string;
};

const BACKGROUND_OVERDRAW = 96;

const PARTICLES: ReadonlyArray<readonly [number, number, number]> = [
  [0.12, 0.18, 2.8],
  [0.82, 0.2, 2.2],
  [0.66, 0.42, 3.2],
  [0.18, 0.58, 2.1],
  [0.86, 0.72, 2.7],
  [0.38, 0.84, 2.4],
  [0.92, 0.46, 1.8],
  [0.28, 0.36, 1.7],
  [0.58, 0.68, 2],
];

const usePalette = (isLight: boolean, primaryColor?: string) => {
  const primary = normalizeHexColor(primaryColor, '#107C10');

  if (isLight) {
    return {
      base: '#FCFBFF',
      start: '#FCFBFF',
      mid: '#F4F3FA',
      end: '#FFFFFF',
      primary,
      primarySoft: shiftColor(primary, 0.55),
      secondary: '#8D7BD8',
      accent: '#5AA9E6',
      hazeOpacity: 0.4,
      lineOpacity: 0.32,
      particleOpacity: 0.36,
    };
  }

  return {
    base: '#10121B',
    start: '#10121B',
    mid: '#181827',
    end: '#0B0E15',
    primary: shiftColor(primary, 0.38),
    primarySoft: shiftColor(primary, 0.12),
    secondary: '#8D7BD8',
    accent: '#5AA9E6',
    hazeOpacity: 0.26,
    lineOpacity: 0.3,
    particleOpacity: 0.38,
  };
};

const XboxSymbolBackground = ({isLight, primaryColor}: Props) => {
  const {width: windowWidth, height: windowHeight} = useWindowDimensions();
  const [layoutSize, setLayoutSize] = useState({width: 0, height: 0});
  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const {width: w, height: h} = e.nativeEvent.layout;
    if (w > 0 && h > 0) {
      setLayoutSize(prev =>
        prev.width === Math.round(w) && prev.height === Math.round(h)
          ? prev
          : {width: Math.round(w), height: Math.round(h)},
      );
    }
  }, []);

  const width = Math.max(1, layoutSize.width || windowWidth);
  const height = Math.max(
    1,
    layoutSize.height || windowHeight + BACKGROUND_OVERDRAW,
  );
  const palette = usePalette(isLight, primaryColor);

  if (Platform.isTV) {
    return (
      <View
        pointerEvents="none"
        style={[styles.background, {backgroundColor: palette.base}]}
      />
    );
  }

  return (
    <View
      pointerEvents="none"
      onLayout={handleLayout}
      renderToHardwareTextureAndroid={true}
      style={[styles.background, {backgroundColor: palette.base}]}>
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="ambientBase" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={palette.start} />
            <Stop offset="0.52" stopColor={palette.mid} />
            <Stop offset="1" stopColor={palette.end} />
          </LinearGradient>
          <RadialGradient id="ambientCorner" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={palette.primarySoft} stopOpacity="0.24" />
            <Stop offset="0.52" stopColor={palette.primarySoft} stopOpacity="0.08" />
            <Stop offset="1" stopColor={palette.primarySoft} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="hazePrimary" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={palette.primary} stopOpacity="0.55" />
            <Stop offset="0.46" stopColor={palette.primary} stopOpacity="0.18" />
            <Stop offset="1" stopColor={palette.primary} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="hazeSecondary" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={palette.secondary} stopOpacity="0.38" />
            <Stop offset="0.5" stopColor={palette.secondary} stopOpacity="0.11" />
            <Stop offset="1" stopColor={palette.secondary} stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id="flowLine" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={palette.primary} stopOpacity="0" />
            <Stop offset="0.42" stopColor={palette.primary} stopOpacity="0.65" />
            <Stop offset="0.7" stopColor={palette.accent} stopOpacity="0.45" />
            <Stop offset="1" stopColor={palette.accent} stopOpacity="0" />
          </LinearGradient>
        </Defs>

        <Rect width={width} height={height} fill="url(#ambientBase)" />
        <Ellipse
          cx={width * 0.82}
          cy={height * 0.08}
          rx={width * 0.7}
          ry={height * 0.28}
          fill="url(#ambientCorner)"
        />
        <Ellipse
          cx={width * 0.76}
          cy={height * 0.28}
          rx={width * 0.58}
          ry={height * 0.2}
          fill="url(#hazePrimary)"
          opacity={palette.hazeOpacity}
          transform={`rotate(-14 ${width * 0.76} ${height * 0.28})`}
        />
        <Ellipse
          cx={width * 0.2}
          cy={height * 0.78}
          rx={width * 0.54}
          ry={height * 0.22}
          fill="url(#hazeSecondary)"
          opacity={palette.hazeOpacity * 0.8}
          transform={`rotate(16 ${width * 0.2} ${height * 0.78})`}
        />
        <Path
          d={`M ${-width * 0.2} ${height * 0.3}
              C ${width * 0.16} ${height * 0.17},
                ${width * 0.62} ${height * 0.44},
                ${width * 1.18} ${height * 0.3}`}
          stroke="url(#flowLine)"
          strokeWidth={1.8}
          strokeLinecap="round"
          fill="none"
          opacity={palette.lineOpacity}
        />
        <Path
          d={`M ${-width * 0.16} ${height * 0.68}
              C ${width * 0.28} ${height * 0.52},
                ${width * 0.7} ${height * 0.84},
                ${width * 1.14} ${height * 0.68}`}
          stroke="url(#flowLine)"
          strokeWidth={2.2}
          strokeLinecap="round"
          fill="none"
          opacity={palette.lineOpacity * 0.72}
        />
        <Path
          d={`M ${width * 0.14} ${height * 1.05}
              C ${width * 0.02} ${height * 0.7},
                ${width * 0.58} ${height * 0.48},
                ${width * 0.86} ${height * 0.06}`}
          stroke="url(#flowLine)"
          strokeWidth={1}
          strokeDasharray="3 12"
          strokeLinecap="round"
          fill="none"
          opacity={palette.lineOpacity * 0.68}
        />
        {PARTICLES.map(([x, y, radius], index) => (
          <Circle
            key={`particle-${index}`}
            cx={width * x}
            cy={height * y}
            r={radius}
            fill={index % 2 === 0 ? palette.primary : palette.accent}
            opacity={palette.particleOpacity}
          />
        ))}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  background: {
    ...StyleSheet.absoluteFillObject,
    bottom: -BACKGROUND_OVERDRAW,
    overflow: 'hidden',
  },
});

export default React.memo(XboxSymbolBackground);
