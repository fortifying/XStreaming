import React from 'react';
import {StyleProp, StyleSheet, Text, View, ViewStyle} from 'react-native';
import AnalogStick from '../AnalogStick';
import {ButtonConfig, CustomStickTarget} from './CustomTouchButton';

type Props = {
  control: ButtonConfig;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
  isEditorPreview?: boolean;
  onStickMove?: (id: string, position: {x: number; y: number}) => void;
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const CustomTouchPad: React.FC<Props> = ({
  control,
  opacity = 1,
  style,
  isEditorPreview = false,
  onStickMove,
}) => {
  const [active, setActive] = React.useState(false);
  const activeRef = React.useRef(false);

  const stick: CustomStickTarget = control.stick || 'right';
  const isSwipeMode =
    (control.padMode ?? (stick === 'left' ? 'joystick' : 'swipe')) === 'swipe';
  const sensitivity = control.sensitivity ?? 1.2;
  const scale = control.scale ?? 1;
  const width = Math.round((control.width ?? 150) * scale);
  const height = Math.round((control.height ?? 110) * scale);
  const effectiveOpacity = control.opacity ?? opacity;
  const joystickRadius = Math.max(
    36,
    Math.round((Math.min(width, height) * 0.7) / sensitivity),
  );

  const stickRef = React.useRef(stick);
  stickRef.current = stick;
  const onStickMoveRef = React.useRef(onStickMove);
  onStickMoveRef.current = onStickMove;

  React.useEffect(() => {
    return () => {
      if (activeRef.current) {
        onStickMoveRef.current?.(stickRef.current, {x: 0, y: 0});
      }
    };
  }, []);

  const handleStickChange = React.useCallback(
    (data: {x?: number; y?: number}) => {
      const nx = clamp(Number(data?.x ?? 0), -1, 1);
      const ny = clamp(Number(data?.y ?? 0), -1, 1);
      const moving = Math.abs(nx) > 0.01 || Math.abs(ny) > 0.01;
      if (moving !== activeRef.current) {
        activeRef.current = moving;
        setActive(moving);
      }
      onStickMoveRef.current?.(stickRef.current, {x: nx, y: ny});
    },
    [],
  );

  const displayLabel =
    control.label?.trim() || (stick === 'left' ? 'MOVE PAD' : 'AIM PAD');

  const padFrame = (
    <View
      pointerEvents="none"
      style={[
        styles.pad,
        {
          width,
          height,
          opacity: effectiveOpacity,
          borderColor: active ? '#34D399' : 'rgba(255, 255, 255, 0.42)',
          backgroundColor: active
            ? 'rgba(16, 185, 129, 0.22)'
            : control.color || 'rgba(18, 22, 28, 0.48)',
        },
      ]}>
      <Text numberOfLines={1} style={styles.label}>
        {displayLabel}
      </Text>
      <View style={styles.crosshairH} />
      <View style={styles.crosshairV} />
    </View>
  );

  if (isEditorPreview) {
    return <View style={style}>{padFrame}</View>;
  }

  return (
    <View style={[style, {width, height, overflow: 'hidden', borderRadius: 16}]}>
      {padFrame}
      <AnalogStick
        style={StyleSheet.absoluteFill}
        radius={isSwipeMode ? 100 : joystickRadius}
        handleRadius={16}
        hideVisuals
        touchpadMode={isSwipeMode}
        touchpadSensitivity={sensitivity}
        onStickChange={handleStickChange}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  pad: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  label: {
    position: 'absolute',
    top: 8,
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: {width: 0, height: 1},
    textShadowRadius: 2,
  },
  crosshairH: {
    position: 'absolute',
    width: 14,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  crosshairV: {
    position: 'absolute',
    width: 1,
    height: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
});

export default CustomTouchPad;
