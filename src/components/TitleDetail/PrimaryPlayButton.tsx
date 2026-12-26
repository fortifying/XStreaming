import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {Icon, useTheme} from 'react-native-paper';

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) ? null : [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) ? null : [r, g, b];
  }
  return null;
}

function isLightHex(hex: string): boolean {
  const rgb = parseHexRgb(hex);
  if (!rgb) {
    return false;
  }
  const [r, g, b] = rgb.map(v => v / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.55;
}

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
  const theme = useTheme();
  const isLight = !theme.dark;
  const primaryColor = theme.colors.primary || '#188844';
  const fgColor = isLightHex(primaryColor) ? '#0B110E' : '#FFFFFF';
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
        {height, borderRadius: radius, backgroundColor: primaryColor},
        fullWidth ? styles.fullWidth : styles.autoWidth,
        isInactive && styles.disabled,
        (focused || nativeFocused) && [
          styles.focused,
          {borderColor: isLight ? '#111827' : '#FFFFFF'},
        ],
        pressed && !isInactive && styles.pressed,
      ]}>
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="small" color={fgColor} />
        ) : (
          <Icon source="play" size={compact ? 18 : 20} color={fgColor} />
        )}
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            {color: fgColor},
            compact && styles.labelCompact,
          ]}>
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
    gap: 6,
    height: '100%',
  },
  label: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: 0.1,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  labelCompact: {
    fontSize: 14,
    lineHeight: 18,
  },
  focused: {
    borderColor: '#FFFFFF',
    borderWidth: 2,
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
