import React from 'react';
import {StyleProp, StyleSheet, Text, View, ViewStyle} from 'react-native';
import ButtonView from '../ButtonView';

export type CustomButtonShape = 'circle' | 'pill' | 'rect';
export type CustomButtonMode = 'hold' | 'toggle';
export type CustomStickTarget = 'left' | 'right';
export type CustomPadBehavior = 'swipe' | 'joystick';

export type ButtonConfig = {
  id?: string;
  type?: 'default' | 'custom_button' | 'custom_pad';
  name: string;
  label?: string;
  actions?: string[];
  shape?: CustomButtonShape;
  mode?: CustomButtonMode;
  stick?: CustomStickTarget;
  padMode?: CustomPadBehavior;
  sensitivity?: number;
  color?: string;
  opacity?: number;
  x: number;
  y: number;
  scale?: number;
  show?: boolean;
  width?: number;
  height?: number;
};

export const XBOX_ACTION_OPTIONS: Array<{value: string; label: string}> = [
  {value: 'A', label: 'A'},
  {value: 'B', label: 'B'},
  {value: 'X', label: 'X'},
  {value: 'Y', label: 'Y'},
  {value: 'LeftShoulder', label: 'LB'},
  {value: 'RightShoulder', label: 'RB'},
  {value: 'LeftTrigger', label: 'LT'},
  {value: 'RightTrigger', label: 'RT'},
  {value: 'LeftThumb', label: 'LS'},
  {value: 'RightThumb', label: 'RS'},
  {value: 'DPadUp', label: 'Up'},
  {value: 'DPadDown', label: 'Down'},
  {value: 'DPadLeft', label: 'Left'},
  {value: 'DPadRight', label: 'Right'},
  {value: 'View', label: 'View'},
  {value: 'Menu', label: 'Menu'},
  {value: 'Nexus', label: 'Xbox'},
];

export const getControlKey = (button: ButtonConfig): string =>
  button.id || button.name;

export const isCustomTouchButton = (button: ButtonConfig): boolean =>
  button.type === 'custom_button';

export const isCustomTouchPad = (button: ButtonConfig): boolean =>
  button.type === 'custom_pad';

const SHAPE_DIMENSIONS: Record<
  CustomButtonShape,
  {width: number; height: number; borderRadius: number}
> = {
  circle: {width: 56, height: 56, borderRadius: 999},
  pill: {width: 96, height: 44, borderRadius: 999},
  rect: {width: 68, height: 48, borderRadius: 12},
};

type Props = {
  control: ButtonConfig;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
  isEditorPreview?: boolean;
  onPressIn?: (actions: string | string[]) => void;
  onPressOut?: (actions: string | string[]) => void;
};

const CustomTouchButton: React.FC<Props> = ({
  control,
  opacity = 1,
  style,
  isEditorPreview = false,
  onPressIn,
  onPressOut,
}) => {
  const [pressed, setPressed] = React.useState(false);
  const [latched, setLatched] = React.useState(false);
  const pressedRef = React.useRef(false);
  const latchedRef = React.useRef(false);

  const actions = React.useMemo(() => {
    if (control.actions && control.actions.length > 0) {
      return control.actions;
    }
    return control.name ? [control.name] : [];
  }, [control.actions, control.name]);

  const actionsRef = React.useRef(actions);
  actionsRef.current = actions;
  const onPressInRef = React.useRef(onPressIn);
  onPressInRef.current = onPressIn;
  const onPressOutRef = React.useRef(onPressOut);
  onPressOutRef.current = onPressOut;

  React.useEffect(() => {
    return () => {
      if (latchedRef.current && actionsRef.current.length > 0) {
        onPressOutRef.current?.(actionsRef.current);
      }
      if (pressedRef.current && actionsRef.current.length > 0) {
        onPressOutRef.current?.(actionsRef.current);
      }
    };
  }, []);

  const shape: CustomButtonShape = control.shape || 'circle';
  const mode: CustomButtonMode = control.mode || 'hold';
  const scale = control.scale ?? 1;
  const baseDim = SHAPE_DIMENSIONS[shape];
  const width = Math.round((control.width ?? baseDim.width) * scale);
  const height = Math.round((control.height ?? baseDim.height) * scale);
  const fontSize = Math.max(11, Math.min(18, Math.round(13 * scale)));
  const isActive = mode === 'toggle' ? latched : pressed;
  const effectiveOpacity = control.opacity ?? opacity;

  const displayLabel = React.useMemo(() => {
    const trimmed = control.label?.trim();
    if (trimmed) {
      return trimmed;
    }
    return actions.join('+') || 'BTN';
  }, [control.label, actions]);

  const handleNativePressIn = React.useCallback(() => {
    if (isEditorPreview || actionsRef.current.length === 0) {
      return;
    }
    if (mode === 'toggle') {
      const next = !latchedRef.current;
      latchedRef.current = next;
      setLatched(next);
      if (next) {
        onPressInRef.current?.(actionsRef.current);
      } else {
        onPressOutRef.current?.(actionsRef.current);
      }
      return;
    }
    if (!pressedRef.current) {
      pressedRef.current = true;
      setPressed(true);
      onPressInRef.current?.(actionsRef.current);
    }
  }, [isEditorPreview, mode]);

  const handleNativePressOut = React.useCallback(() => {
    if (isEditorPreview || mode === 'toggle' || actionsRef.current.length === 0) {
      return;
    }
    if (pressedRef.current) {
      pressedRef.current = false;
      setPressed(false);
      onPressOutRef.current?.(actionsRef.current);
    }
  }, [isEditorPreview, mode]);

  const containerStyle: ViewStyle = {
    width,
    height,
    borderRadius: baseDim.borderRadius,
    backgroundColor: isActive
      ? 'rgba(16, 185, 129, 0.34)'
      : control.color || 'rgba(18, 22, 28, 0.72)',
    borderColor: isActive ? '#34D399' : 'rgba(255, 255, 255, 0.48)',
    opacity: effectiveOpacity,
  };

  const content = (
    <View pointerEvents="none" style={[styles.button, containerStyle]}>
      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        style={[styles.label, {fontSize}]}>
        {displayLabel}
      </Text>
      {mode === 'toggle' && isActive && (
        <View style={[styles.toggleBadge, styles.toggleBadgeActive]}>
          <Text style={styles.toggleBadgeText}>ON</Text>
        </View>
      )}
    </View>
  );

  if (isEditorPreview) {
    return <View style={style}>{content}</View>;
  }

  return (
    <View style={[style, {width, height}]}>
      {content}
      <ButtonView
        buttonName=""
        style={StyleSheet.absoluteFill}
        onPressIn={handleNativePressIn}
        onPressOut={handleNativePressOut}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  button: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  label: {
    color: '#FFFFFF',
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: {width: 0, height: 1},
    textShadowRadius: 2,
  },
  toggleBadge: {
    marginTop: 1,
    paddingHorizontal: 4,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  toggleBadgeActive: {
    backgroundColor: '#10B981',
  },
  toggleBadgeText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});

export default CustomTouchButton;
