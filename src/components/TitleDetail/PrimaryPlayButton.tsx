import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {Defs, LinearGradient, Rect, Stop} from 'react-native-svg';
import {Icon} from 'react-native-paper';

interface PrimaryPlayButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  focused?: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  hasTVPreferredFocus?: boolean;
}

const PrimaryPlayButton: React.FC<PrimaryPlayButtonProps> = ({
  label,
  onPress,
  loading = false,
  disabled = false,
  focused = false,
  fullWidth = false,
  compact = false,
  hasTVPreferredFocus = false,
}) => {
  const height = compact ? 42 : 48;
  const radius = height / 2;
  const isInactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled: isInactive, busy: loading}}
      disabled={isInactive}
      focusable={!isInactive}
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={onPress}
      style={({pressed, focused: nativeFocused}: any) => [
        styles.button,
        {height, borderRadius: radius},
        fullWidth ? styles.fullWidth : styles.autoWidth,
        isInactive && styles.disabled,
        (focused || nativeFocused) && styles.focused,
        pressed && !isInactive && styles.pressed,
      ]}>
      <View
        style={[
          StyleSheet.absoluteFill,
          {borderRadius: radius, overflow: 'hidden'},
        ]}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 100 100"
          preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="xboxPlayGrad" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#188844" />
              <Stop offset="1" stopColor="#107C10" />
            </LinearGradient>
          </Defs>
          <Rect
            x="0"
            y="0"
            width="100"
            height="100"
            fill="url(#xboxPlayGrad)"
          />
        </Svg>
      </View>

      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Icon source="play" size={compact ? 18 : 20} color="#FFFFFF" />
        )}
        <Text
          numberOfLines={1}
          style={[styles.label, compact && styles.labelCompact]}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  fullWidth: {
    flex: 1,
    minWidth: 0,
  },
  autoWidth: {
    minWidth: 200,
    alignSelf: 'flex-start',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
  labelCompact: {
    fontSize: 14,
  },
  focused: {
    borderColor: '#FFFFFF',
    borderWidth: 2.5,
  },
  pressed: {
    opacity: 0.9,
    transform: [{scale: 0.98}],
  },
  disabled: {
    opacity: 0.5,
  },
});

export default React.memo(PrimaryPlayButton);
