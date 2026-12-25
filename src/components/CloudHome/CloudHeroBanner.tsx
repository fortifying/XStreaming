import React from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {Defs, LinearGradient, Rect, Stop} from 'react-native-svg';
import {Icon, useTheme} from 'react-native-paper';
import {useTranslation} from 'react-i18next';
import {normalizeImageUrl} from '../TitleDetail/titleDetailMedia';
import {CLOUD_PALETTE} from './layoutMetrics';

interface CloudHeroBannerProps {
  items: any[];
  activeIndex: number;
  previewItem?: any | null;
  onSelectIndex: (index: number) => void;
  height: number;
  paddingH: number;
  isTvMode: boolean;
  compact?: boolean;
  isGamepadActive: boolean;
  focusedAction?: 'play' | 'star' | null;
  accentColor: string;
  isStarred: (item: any) => boolean;
  onPlay: (item: any) => void;
  onOpenDetail: (item: any) => void;
  onToggleStar: (item: any) => void;
}

const resolveHeroArtwork = (item: any): string | null => {
  if (!item) {
    return null;
  }
  const candidates = [
    item.Image_Hero?.URL,
    item.Image_TitledHeroArt?.URL,
    item.image_urls?.hero,
    item.Image_FeaturePromotionalSquareArt?.URL,
    item.Image_Poster?.URL,
    item.Image_Tile?.URL,
    item.image_urls?.poster,
    item.image_urls?.box_art,
    Array.isArray(item.Images)
      ? item.Images.find((img: any) => img?.ImagePurpose === 'BrandedKeyArt')
          ?.URL
      : null,
    Array.isArray(item.Images)
      ? item.Images.find((img: any) => img?.ImagePurpose === 'SuperHeroArt')
          ?.URL
      : null,
  ];
  for (const raw of candidates) {
    const normalized = normalizeImageUrl(raw);
    if (normalized) {
      return normalized;
    }
  }
  return null;
};

const getHeroItemId = (item: any): string =>
  String(item?.productId || item?.XCloudTitleId || item?.titleId || '');

const CloudHeroBanner: React.FC<CloudHeroBannerProps> = ({
  items,
  activeIndex,
  previewItem = null,
  onSelectIndex,
  height,
  paddingH,
  isTvMode,
  compact = false,
  isGamepadActive,
  focusedAction = null,
  accentColor,
  isStarred,
  onPlay,
  onOpenDetail,
  onToggleStar,
}) => {
  const theme = useTheme();
  const isLight = !theme.dark;
  const {t} = useTranslation();

  const heroItems = React.useMemo(() => items.slice(0, 4), [items]);
  const safeIndex =
    heroItems.length > 0 ? Math.min(activeIndex, heroItems.length - 1) : 0;
  const activeItem = previewItem || heroItems[safeIndex];
  const activeItemId = getHeroItemId(activeItem);
  const activeDotIndex = React.useMemo(() => {
    if (!previewItem) {
      return safeIndex;
    }
    const previewId = getHeroItemId(previewItem);
    return heroItems.findIndex(item => getHeroItemId(item) === previewId);
  }, [previewItem, heroItems, safeIndex]);

  const artUrl = resolveHeroArtwork(activeItem);
  const [prevArtUrl, setPrevArtUrl] = React.useState<string | null>(null);
  const currentArtRef = React.useRef<string | null>(artUrl);
  const lastItemIdRef = React.useRef<string>(activeItemId);
  const reduceMotionRef = React.useRef(false);
  const artOpacity = React.useRef(new Animated.Value(1)).current;
  const contentAnim = React.useRef(new Animated.Value(1)).current;

  React.useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (mounted) {
          reduceMotionRef.current = Boolean(enabled);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  React.useEffect(() => {
    if (!activeItemId || activeItemId === lastItemIdRef.current) {
      return;
    }
    const outgoingArt = currentArtRef.current;
    lastItemIdRef.current = activeItemId;
    currentArtRef.current = artUrl;

    if (reduceMotionRef.current) {
      setPrevArtUrl(null);
      artOpacity.setValue(1);
      contentAnim.setValue(1);
      return;
    }

    if (artUrl && artUrl !== outgoingArt) {
      setPrevArtUrl(outgoingArt);
      artOpacity.setValue(0);
      Animated.timing(artOpacity, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start(({finished}) => {
        if (finished) {
          setPrevArtUrl(null);
        }
      });
    } else {
      setPrevArtUrl(null);
      artOpacity.setValue(1);
    }

    contentAnim.setValue(0);
    Animated.timing(contentAnim, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [activeItemId, artUrl, artOpacity, contentAnim]);

  if (!activeItem) {
    return null;
  }

  const title =
    activeItem.ProductTitle || activeItem.title || activeItem.name || '';
  const publisher =
    activeItem.PublisherName ||
    activeItem.DeveloperName ||
    activeItem.details?.publisherName ||
    '';
  const rawDesc =
    activeItem.ProductDescription ||
    activeItem.ShortDescription ||
    activeItem.details?.description ||
    '';
  const description = typeof rawDesc === 'string' ? rawDesc.trim() : '';
  const categories: string[] = Array.isArray(activeItem.Categories)
    ? activeItem.Categories.filter(
        (c: any) => typeof c === 'string' && c.trim().length > 0,
      ).slice(0, 2)
    : [];
  const starred = isStarred(activeItem);
  const baseBg = isLight ? '#F1F3F6' : CLOUD_PALETTE.bg;

  return (
    <View
      style={[
        styles.container,
        {
          height,
          backgroundColor: baseBg,
        },
      ]}>
      {prevArtUrl ? (
        <Image
          source={{uri: prevArtUrl, cache: 'force-cache'}}
          style={styles.heroImage}
          resizeMode="cover"
          resizeMethod="resize"
          fadeDuration={0}
        />
      ) : null}
      {artUrl ? (
        <Animated.Image
          source={{uri: artUrl, cache: 'force-cache'}}
          style={[styles.heroImage, {opacity: artOpacity}]}
          resizeMode="cover"
          resizeMethod="resize"
          fadeDuration={0}
        />
      ) : null}

      {/* Multi-stop gradients: keep right artwork vibrant while fading cleanly into bg */}
      <Svg
        width="100%"
        height="100%"
        style={StyleSheet.absoluteFill}
        pointerEvents="none">
        <Defs>
          <LinearGradient id="heroHoriz" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={baseBg} stopOpacity={isLight ? '0.94' : '0.96'} />
            <Stop offset="0.28" stopColor={baseBg} stopOpacity={isLight ? '0.72' : '0.78'} />
            <Stop offset="0.54" stopColor={baseBg} stopOpacity={isLight ? '0.16' : '0.26'} />
            <Stop offset="0.86" stopColor={baseBg} stopOpacity={isLight ? '0.02' : '0.04'} />
            <Stop offset="1" stopColor={baseBg} stopOpacity={isLight ? '0.10' : '0.32'} />
          </LinearGradient>
          <LinearGradient id="heroVert" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={baseBg} stopOpacity={isLight ? '0.28' : '0.92'} />
            <Stop offset="0.18" stopColor={baseBg} stopOpacity={isLight ? '0.04' : '0.18'} />
            <Stop offset="0.62" stopColor={baseBg} stopOpacity={isLight ? '0.02' : '0.06'} />
            <Stop offset="1" stopColor={baseBg} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#heroHoriz)" />
        <Rect width="100%" height="100%" fill="url(#heroVert)" />
      </Svg>

      <View
        style={[
          styles.contentOverlay,
          {
            paddingHorizontal: paddingH,
            paddingBottom: isTvMode ? 24 : compact ? 10 : 18,
          },
        ]}>
        <Animated.View
          style={[
            styles.textBlock,
            compact && styles.textBlockCompact,
            {
              opacity: contentAnim,
              transform: [
                {
                  translateY: contentAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [6, 0],
                  }),
                },
              ],
            },
          ]}>
          <Pressable onPress={() => onOpenDetail(activeItem)}>
            <Text
              numberOfLines={isTvMode ? 2 : 1}
              style={[
                styles.title,
                compact && styles.titleCompact,
                isTvMode && styles.titleTv,
                isLight && styles.titleLight,
              ]}>
              {title}
            </Text>
          </Pressable>

          {publisher && !compact ? (
            <Text
              numberOfLines={1}
              style={[
                styles.publisher,
                isTvMode && styles.publisherTv,
                isLight && styles.publisherLight,
              ]}>
              {publisher}
            </Text>
          ) : null}

          {(categories.length > 0 || (compact && publisher)) && (
            <View style={styles.genreRow}>
              {compact && publisher ? (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.publisherCompact,
                    isLight && styles.publisherLight,
                  ]}>
                  {publisher}
                </Text>
              ) : null}
              {categories.slice(0, compact ? 2 : 2).map(cat => (
                <View
                  key={cat}
                  style={[
                    styles.genrePill,
                    compact && styles.genrePillCompact,
                    isLight && styles.genrePillLight,
                  ]}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.genreText,
                      compact && styles.genreTextCompact,
                      isTvMode && styles.genreTextTv,
                      isLight && styles.genreTextLight,
                    ]}>
                    {cat}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {description && (!compact || height >= 152) ? (
            <Text
              numberOfLines={isTvMode ? 3 : compact ? 1 : 2}
              style={[
                styles.description,
                compact && styles.descriptionCompact,
                isTvMode && styles.descriptionTv,
                isLight && styles.descriptionLight,
              ]}>
              {description}
            </Text>
          ) : null}

          <View style={[styles.actionsRow, compact && styles.actionsRowCompact]}>
            <Pressable
              focusable={true}
              onPress={() => onPlay(activeItem)}
              style={({pressed, focused}: any) => [
                styles.playCta,
                compact && styles.playCtaCompact,
                isTvMode && styles.playCtaTv,
                {backgroundColor: accentColor, shadowColor: accentColor},
                isLight && styles.playCtaLight,
                (focused || (isGamepadActive && focusedAction === 'play')) && [
                  styles.ctaFocused,
                  {borderColor: isLight ? '#111827' : '#FFFFFF'},
                ],
                pressed && styles.pressed,
              ]}>
              <Icon
                source="play"
                size={isTvMode ? 22 : compact ? 16 : 19}
                color="#FFFFFF"
              />
              <Text
                style={[
                  styles.playCtaText,
                  compact && styles.playCtaTextCompact,
                  isTvMode && styles.playCtaTextTv,
                ]}>
                {t('Play', {defaultValue: 'Play'})}
              </Text>
            </Pressable>

            <Pressable
              focusable={true}
              accessibilityLabel={
                starred
                  ? t('Favorited', {defaultValue: 'Favorited'})
                  : t('Add to favorites', {defaultValue: 'Add to favorites'})
              }
              onPress={() => onToggleStar(activeItem)}
              style={({pressed, focused}: any) => [
                styles.starButton,
                compact && styles.starButtonCompact,
                isTvMode && styles.starButtonTv,
                isLight && styles.starButtonLight,
                (focused || (isGamepadActive && focusedAction === 'star')) && [
                  styles.starButtonFocused,
                  {borderColor: isLight ? accentColor : '#FFFFFF'},
                ],
                pressed && styles.pressed,
              ]}>
              <Icon
                source={starred ? 'heart' : 'heart-outline'}
                size={isTvMode ? 22 : compact ? 16 : 20}
                color={
                  starred
                    ? accentColor
                    : isLight
                    ? '#111827'
                    : CLOUD_PALETTE.textPrimary
                }
              />
            </Pressable>
          </View>
        </Animated.View>

        {heroItems.length > 1 && (
          <View style={styles.dotsRow}>
            {heroItems.map((item, idx) => {
              const isActiveDot = idx === activeDotIndex;
              const key =
                item.productId || item.XCloudTitleId || item.titleId || idx;
              return (
                <Pressable
                  key={String(key)}
                  onPress={() => onSelectIndex(idx)}
                  hitSlop={{top: 10, bottom: 10, left: 6, right: 6}}
                  style={[
                    styles.dot,
                    isActiveDot
                      ? [styles.dotActive, {backgroundColor: accentColor}]
                      : isLight
                      ? styles.dotInactiveLight
                      : styles.dotInactive,
                  ]}
                />
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  heroImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  contentOverlay: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 16,
  },
  textBlock: {
    flex: 1,
    maxWidth: 560,
    minWidth: 0,
    gap: 8,
  },
  textBlockCompact: {
    maxWidth: 440,
    gap: 4,
  },
  title: {
    color: CLOUD_PALETTE.textPrimary,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.4,
    lineHeight: 38,
  },
  titleCompact: {
    fontSize: 21,
    lineHeight: 25,
  },
  titleTv: {
    fontSize: 40,
    lineHeight: 46,
  },
  titleLight: {
    color: '#111827',
  },
  publisher: {
    color: CLOUD_PALETTE.textSecondary,
    fontSize: 13.5,
    fontWeight: '600',
  },
  publisherCompact: {
    color: CLOUD_PALETTE.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
    marginRight: 2,
  },
  publisherTv: {
    fontSize: 15,
  },
  publisherLight: {
    color: '#4B5563',
  },
  genreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  genrePill: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  genrePillCompact: {
    paddingHorizontal: 8,
    paddingVertical: 1.5,
    borderRadius: 10,
  },
  genrePillLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderColor: 'rgba(17, 24, 39, 0.12)',
  },
  genreText: {
    color: CLOUD_PALETTE.textPrimary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  genreTextCompact: {
    fontSize: 10,
  },
  genreTextTv: {
    fontSize: 12.5,
  },
  genreTextLight: {
    color: '#1F2937',
  },
  description: {
    color: 'rgba(245, 245, 245, 0.80)',
    fontSize: 13,
    lineHeight: 19,
  },
  descriptionCompact: {
    fontSize: 11.5,
    lineHeight: 15,
  },
  descriptionTv: {
    fontSize: 14.5,
    lineHeight: 21,
  },
  descriptionLight: {
    color: '#374151',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  actionsRowCompact: {
    gap: 8,
    marginTop: 4,
  },
  playCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 22,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    elevation: 4,
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.22,
    shadowRadius: 6,
  },
  playCtaLight: {
    borderColor: 'transparent',
    elevation: 2,
    shadowOpacity: 0.16,
    shadowRadius: 4,
  },
  playCtaCompact: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    gap: 4,
  },
  playCtaTv: {
    height: 50,
    paddingHorizontal: 28,
    borderRadius: 25,
  },
  playCtaText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  playCtaTextCompact: {
    fontSize: 12,
  },
  playCtaTextTv: {
    fontSize: 16,
  },
  ctaFocused: {
    borderColor: '#FFFFFF',
    transform: [{scale: 1.04}],
  },
  starButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(28, 34, 43, 0.82)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  starButtonCompact: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  starButtonTv: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  starButtonLight: {
    backgroundColor: '#FFFFFF',
    borderColor: 'rgba(17, 24, 39, 0.14)',
    elevation: 1,
  },
  starButtonFocused: {
    borderWidth: 2.5,
    transform: [{scale: 1.06}],
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: 6,
  },
  dot: {
    height: 7,
    borderRadius: 4,
  },
  dotActive: {
    width: 22,
  },
  dotInactive: {
    width: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.30)',
  },
  dotInactiveLight: {
    width: 7,
    backgroundColor: 'rgba(17, 24, 39, 0.26)',
  },
  pressed: {
    opacity: 0.82,
    transform: [{scale: 0.97}],
  },
});

export default React.memo(CloudHeroBanner);
