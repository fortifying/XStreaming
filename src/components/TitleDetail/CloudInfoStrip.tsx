import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {Icon, useTheme} from 'react-native-paper';
import {useTranslation} from 'react-i18next';

interface CloudInfoStripProps {
  compact?: boolean;
  capabilities?: string[];
}

const CAPABILITY_ICON_MAP: Record<string, string> = {
  'Cloud Gaming': 'cloud-outline',
  'Touch Controls': 'gesture-tap',
  'Optimized for Xbox': 'gamepad-variant-outline',
  'Online Multiplayer': 'account-group-outline',
  'Co-op': 'account-multiple-outline',
  '60 FPS': 'speedometer',
  HDR10: 'brightness-6',
};

const CloudInfoStrip: React.FC<CloudInfoStripProps> = ({
  compact = false,
  capabilities = ['Cloud Gaming'],
}) => {
  const {t} = useTranslation();
  const theme = useTheme();
  const isLight = !theme.dark;
  const mutedColor = isLight ? '#4B5563' : '#A0A5AE';
  const dividerColor = isLight
    ? 'rgba(17, 24, 39, 0.14)'
    : 'rgba(255, 255, 255, 0.12)';

  const items = React.useMemo(() => {
    return capabilities.slice(0, 4).map(cap => ({
      key: cap,
      icon: CAPABILITY_ICON_MAP[cap] || 'check-circle-outline',
      label: t(cap, {defaultValue: cap}),
    }));
  }, [capabilities, t]);

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      {items.map((item, idx) => (
        <React.Fragment key={item.key}>
          {idx > 0 && (
            <View style={[styles.divider, {backgroundColor: dividerColor}]} />
          )}
          <View style={styles.item}>
            <Icon
              source={item.icon}
              size={compact ? 14 : 16}
              color={mutedColor}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {color: mutedColor},
                compact && styles.labelCompact,
              ]}>
              {item.label}
            </Text>
          </View>
        </React.Fragment>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 10,
  },
  containerCompact: {
    paddingVertical: 6,
    gap: 8,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  divider: {
    width: 1,
    height: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  label: {
    color: '#A0A5AE',
    fontSize: 12,
    fontWeight: '500',
  },
  labelCompact: {
    fontSize: 11,
  },
});

export default React.memo(CloudInfoStrip);
