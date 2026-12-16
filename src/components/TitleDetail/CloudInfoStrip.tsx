import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {Icon} from 'react-native-paper';
import {useTranslation} from 'react-i18next';

interface CloudInfoStripProps {
  compact?: boolean;
  capabilities?: string[];
  queueWaitSeconds?: number | null;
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
  queueWaitSeconds = null,
}) => {
  const {t} = useTranslation();

  const items = React.useMemo(() => {
    const list: Array<{
      key: string;
      icon: string;
      label: string;
      accent?: boolean;
    }> = [];

    if (queueWaitSeconds !== null) {
      if (queueWaitSeconds > 60) {
        list.push({
          key: 'wait',
          icon: 'clock-outline',
          label: t('Estimated wait: ~{{min}} min', {
            min: Math.ceil(queueWaitSeconds / 60),
          }),
        });
      } else if (queueWaitSeconds > 0) {
        list.push({
          key: 'wait',
          icon: 'clock-outline',
          label: t('Estimated wait: < 1 min'),
        });
      } else {
        list.push({
          key: 'wait',
          icon: 'lightning-bolt',
          label: t('No queue'),
          accent: true,
        });
      }
    }

    const displayCaps = capabilities.slice(
      0,
      queueWaitSeconds !== null ? 3 : 4,
    );
    for (const cap of displayCaps) {
      list.push({
        key: cap,
        icon: CAPABILITY_ICON_MAP[cap] || 'check-circle-outline',
        label: t(cap, {defaultValue: cap}),
      });
    }

    return list;
  }, [capabilities, queueWaitSeconds, t]);

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      {items.map((item, idx) => (
        <React.Fragment key={item.key}>
          {idx > 0 && <View style={styles.divider} />}
          <View style={styles.item}>
            <Icon
              source={item.icon}
              size={compact ? 14 : 16}
              color={item.accent ? '#39D353' : '#A0A5AE'}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                compact && styles.labelCompact,
                item.accent && styles.accentLabel,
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
    fontSize: 12.5,
    fontWeight: '500',
  },
  labelCompact: {
    fontSize: 11.5,
  },
  accentLabel: {
    color: '#39D353',
    fontWeight: '600',
  },
});

export default React.memo(CloudInfoStrip);
