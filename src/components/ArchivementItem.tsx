import React from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {Icon} from 'react-native-paper';
import {useTranslation} from 'react-i18next';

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

export function getAchievementProgress(item: any): number {
  if (!item) {
    return 0;
  }
  if (item.progressState === 'Achieved') {
    return 1;
  }
  const req = item.progression?.requirements?.[0];
  if (req && req.target > 0) {
    return Math.max(0, Math.min(1, Number(req.current || 0) / Number(req.target)));
  }
  return 0;
}

export function getAchievementScore(item: any): number {
  const raw = item?.rewards?.[0]?.value;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function formatUnlockDate(raw?: string): string {
  if (!raw) {
    return '';
  }
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts) || ts <= 0) {
    return '';
  }
  const d = new Date(ts);
  const pad = (n: number) => (n < 10 ? '0' + n : String(n));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type Props = {
  item: any;
  index?: number;
  isFocused?: boolean;
  isTv?: boolean;
  surfaceColor: string;
  textPrimary: string;
  textMuted: string;
  borderColor: string;
  primaryColor: string;
  trackColor: string;
  onPress?: () => void;
  onPressIndex?: (index: number) => void;
};

const ArchivementItem: React.FC<Props> = React.memo(
  ({
    item,
    index = 0,
    isFocused = false,
    isTv = false,
    surfaceColor,
    textPrimary,
    textMuted,
    borderColor,
    primaryColor,
    trackColor,
    onPress,
    onPressIndex,
  }) => {
    const {t} = useTranslation();
    const [imgFailed, setImgFailed] = React.useState(false);

    const progress = getAchievementProgress(item);
    const percent = Math.floor(progress * 100);
    const isAchieved = item?.progressState === 'Achieved';
    const unlockDate = isAchieved
      ? formatUnlockDate(item?.progression?.timeUnlocked)
      : '';
    const score = getAchievementScore(item);
    const imageUrl = item?.mediaAssets?.[0]?.url || '';
    const thumbSize = isTv ? 72 : 62;
    const showProgressBar = progress > 0;

    const handlePress = React.useCallback(() => {
      if (onPressIndex) {
        onPressIndex(index);
      } else if (onPress) {
        onPress();
      }
    }, [onPressIndex, index, onPress]);

    return (
      <Pressable
        focusable={true}
        accessibilityRole="button"
        accessibilityLabel={`${item?.name || ''}, ${percent}%`}
        onPress={handlePress}
        style={({pressed}) => [
          styles.card,
          {
            backgroundColor: surfaceColor,
            borderColor: isFocused ? primaryColor : borderColor,
            borderWidth: isFocused ? 2 : StyleSheet.hairlineWidth,
          },
          isTv && styles.cardTv,
          pressed && styles.cardPressed,
        ]}>
        {isAchieved && (
          <View
            style={[styles.achievedRail, {backgroundColor: primaryColor}]}
            pointerEvents="none"
          />
        )}

        <View
          style={[
            styles.thumbWrap,
            {
              width: thumbSize,
              height: thumbSize,
              backgroundColor: withAlpha(textMuted, 0.14),
              borderColor,
            },
          ]}>
          {imageUrl && !imgFailed ? (
            <Image
              source={{uri: imageUrl, cache: 'force-cache'}}
              resizeMode="cover"
              resizeMethod={Platform.OS === 'android' ? 'resize' : 'auto'}
              fadeDuration={0}
              onError={() => setImgFailed(true)}
              style={{
                width: thumbSize,
                height: thumbSize,
                opacity: isAchieved ? 1 : 0.48,
              }}
            />
          ) : (
            <Icon
              source="trophy-outline"
              size={24}
              color={isAchieved ? primaryColor : textMuted}
            />
          )}

          {!isAchieved && (
            <View style={styles.lockBadge} pointerEvents="none">
              <Icon source="lock" size={13} color="#FFFFFF" />
            </View>
          )}
        </View>

        <View style={styles.contentCol}>
          <View style={styles.topRow}>
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[
                styles.title,
                {color: isAchieved ? textPrimary : withAlpha(textPrimary, 0.85)},
                isTv && styles.titleTv,
              ]}>
              {item?.name || ''}
            </Text>
            {score > 0 && (
              <View style={styles.scoreWrap}>
                <Icon
                  source="alpha-g-circle-outline"
                  color={isAchieved ? primaryColor : textMuted}
                  size={15}
                />
                <Text
                  style={[
                    styles.scoreText,
                    {color: isAchieved ? primaryColor : textMuted},
                  ]}>
                  {score}
                </Text>
              </View>
            )}
          </View>

          {item?.description ? (
            <Text
              numberOfLines={2}
              ellipsizeMode="tail"
              style={[styles.description, {color: textMuted}]}>
              {item.description}
            </Text>
          ) : null}

          {isAchieved && unlockDate ? (
            <View style={styles.unlockedRow}>
              <View style={styles.unlockDateWrap}>
                <Icon
                  source="check-circle-outline"
                  size={13}
                  color={primaryColor}
                />
                <Text
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  style={[styles.unlockDateText, {color: textMuted}]}>
                  {t('Achievement unlocked on', {
                    date: unlockDate,
                    defaultValue: 'Unlocked {{date}}',
                  })}
                </Text>
              </View>
              <Text style={[styles.percentText, {color: primaryColor}]}>
                100%
              </Text>
            </View>
          ) : showProgressBar ? (
            <View style={styles.progressRow}>
              <View
                style={[styles.progressTrack, {backgroundColor: trackColor}]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${percent}%`,
                      backgroundColor: primaryColor,
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.percentText,
                  {color: isAchieved ? primaryColor : textMuted},
                ]}>
                {percent}%
              </Text>
            </View>
          ) : (
            <Text style={[styles.percentTextMuted, {color: textMuted}]}>
              0%
            </Text>
          )}
        </View>
      </Pressable>
    );
  },
);

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 15,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 12,
    overflow: 'hidden',
  },
  cardTv: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  cardPressed: {
    opacity: 0.86,
  },
  achievedRail: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  thumbWrap: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  lockBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentCol: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  titleTv: {
    fontSize: 16,
  },
  scoreWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 0,
  },
  scoreText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  description: {
    fontSize: 12,
    lineHeight: 16,
  },
  unlockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  unlockDateWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  unlockDateText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  progressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  percentText: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  percentTextMuted: {
    fontSize: 11,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
});

export default ArchivementItem;
