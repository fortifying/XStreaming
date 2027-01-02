import React from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {Defs, LinearGradient, Rect, Stop} from 'react-native-svg';
import {Icon, useTheme} from 'react-native-paper';
import {useTranslation} from 'react-i18next';
import {
  fetchStoreMedia,
  normalizeImageUrl,
} from '../TitleDetail/titleDetailMedia';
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
  portrait?: boolean;
  isGamepadActive: boolean;
  focusedAction?: 'play' | 'star' | null;
  accentColor: string;
  isStarred: (item: any) => boolean;
  onPlay: (item: any) => void;
  onOpenDetail: (item: any) => void;
  onToggleStar: (item: any) => void;
}

const isLandscapeMeta = (obj: any): boolean => {
  const w = Number(obj?.Width || obj?.width || 0);
  const h = Number(obj?.Height || obj?.height || 0);
  if (w > 0 && h > 0) {
    return w / h >= 1.3;
  }
  return true;
};

const pickImageFromList = (
  images: any[],
  purposes: string[],
  requireLandscape: boolean,
): string | null => {
  for (const purpose of purposes) {
    const match = images.find(
      (img: any) =>
        img?.ImagePurpose === purpose &&
        img?.URL &&
        (!requireLandscape || isLandscapeMeta(img)),
    );
    if (match?.URL) {
      const normalized = normalizeImageUrl(match.URL);
      if (normalized) {
        return normalized;
      }
    }
  }
  return null;
};

const resolveHeroArtwork = (item: any): string | null => {
  if (!item) {
    return null;
  }
  const images = Array.isArray(item.Images) ? item.Images : [];

  // 1. Prefer clean wide landscape artwork (Image_Hero / SuperHeroArt / TitledHeroArt)
  const landscapeCandidates = [
    item.Image_Hero?.URL && isLandscapeMeta(item.Image_Hero)
      ? item.Image_Hero.URL
      : null,
    item.image_urls?.hero,
    pickImageFromList(images, ['SuperHeroArt'], true),
    item.Image_TitledHeroArt?.URL && isLandscapeMeta(item.Image_TitledHeroArt)
      ? item.Image_TitledHeroArt.URL
      : null,
    pickImageFromList(
      images,
      ['TitledHeroArt', 'BrandedKeyArt', 'Screenshot'],
      true,
    ),
  ];
  for (const raw of landscapeCandidates) {
    const normalized = normalizeImageUrl(raw);
    if (normalized) {
      return normalized;
    }
  }

  // 2. Fallback to any remaining hero/tile/poster art
  const fallbackCandidates = [
    item.Image_Hero?.URL,
    item.Image_TitledHeroArt?.URL,
    pickImageFromList(images, ['SuperHeroArt', 'BrandedKeyArt'], false),
    item.Image_FeaturePromotionalSquareArt?.URL,
    item.Image_Tile?.URL,
    item.image_urls?.box_art,
    item.Image_Poster?.URL,
    item.image_urls?.poster,
  ];
  for (const raw of fallbackCandidates) {
    const normalized = normalizeImageUrl(raw);
    if (normalized) {
      return normalized;
    }
  }
  return null;
};

const getHeroItemId = (item: any): string =>
  String(item?.productId || item?.XCloudTitleId || item?.titleId || '');

const HERO_TOP_BIAS = 0.22;
const DEFAULT_HERO_ASPECT = 16 / 9;

const getHeroImageFrame = (
  containerW: number,
  containerH: number,
  aspectRatio: number,
) => {
  if (containerW <= 0 || containerH <= 0 || !Number.isFinite(aspectRatio) || aspectRatio <= 0) {
    return null;
  }
  const renderedH = containerW / aspectRatio;
  if (renderedH <= containerH) {
    return null;
  }
  const overflow = renderedH - containerH;
  return {
    position: 'absolute' as const,
    left: 0,
    top: -Math.round(overflow * HERO_TOP_BIAS),
    width: containerW,
    height: Math.ceil(renderedH),
  };
};

const getStoreProductId = (item: any): string =>
  String(item?.productId || item?.ProductId || item?.StoreId || '').trim();

const sessionHeroScreenshotMap = new Map<string, string>();

const extractLocalScreenshots = (item: any): string[] => {
  if (!item) {
    return [];
  }
  const imagesArr = Array.isArray(item.Images) ? item.Images : [];
  const rawScreens: any[] = [
    ...(Array.isArray(item.Screenshots) ? item.Screenshots : []),
    ...(Array.isArray(item.screenshots) ? item.screenshots : []),
    ...(Array.isArray(item.details?.screenshots)
      ? item.details.screenshots
      : []),
    ...imagesArr.filter((img: any) => img?.ImagePurpose === 'Screenshot'),
  ];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of rawScreens) {
    const url = normalizeImageUrl(
      typeof entry === 'string'
        ? entry
        : entry?.URL || entry?.url || entry?.Uri,
    );
    if (url && !seen.has(url)) {
      seen.add(url);
      result.push(url);
    }
  }
  return result;
};

const pickSessionScreenshot = (gameId: string, urls: string[]): string | null => {
  if (!urls.length) {
    return null;
  }
  const cached = sessionHeroScreenshotMap.get(gameId);
  if (cached && urls.includes(cached)) {
    return cached;
  }
  const picked = urls[Math.floor(Math.random() * urls.length)];
  if (gameId && picked) {
    sessionHeroScreenshotMap.set(gameId, picked);
  }
  return picked;
};

const CloudHeroBanner: React.FC<CloudHeroBannerProps> = ({
  items,
  activeIndex,
  previewItem = null,
  onSelectIndex,
  height,
  paddingH,
  isTvMode,
  compact = false,
  portrait = false,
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

  const fallbackArtUrl = React.useMemo(
    () => resolveHeroArtwork(activeItem),
    [activeItem],
  );
  const localScreenshotUrl = React.useMemo(() => {
    if (!activeItemId) {
      return null;
    }
    const cached = sessionHeroScreenshotMap.get(activeItemId);
    if (cached) {
      return cached;
    }
    const localUrls = extractLocalScreenshots(activeItem);
    return pickSessionScreenshot(activeItemId, localUrls);
  }, [activeItemId, activeItem]);

  const [fetchedScreenshot, setFetchedScreenshot] = React.useState<{
    itemId: string;
    url: string;
  } | null>(null);

  React.useEffect(() => {
    if (!activeItemId || localScreenshotUrl) {
      return;
    }
    const productId = getStoreProductId(activeItem);
    if (!productId) {
      return;
    }
    let cancelled = false;
    fetchStoreMedia(productId)
      .then(media => {
        if (cancelled || !media?.screenshots?.length) {
          return;
        }
        const picked = pickSessionScreenshot(activeItemId, media.screenshots);
        if (picked && !cancelled) {
          setFetchedScreenshot({itemId: activeItemId, url: picked});
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeItemId, activeItem, localScreenshotUrl]);

  const artUrl =
    localScreenshotUrl ||
    (fetchedScreenshot?.itemId === activeItemId
      ? fetchedScreenshot.url
      : null) ||
    fallbackArtUrl;

  // Double-buffered image slots so the visible image never unmounts or swaps URI (zero blink)
  const [slotUris, setSlotUris] = React.useState<[string | null, string | null]>(
    () => [artUrl, null],
  );
  const slotUrisRef = React.useRef<[string | null, string | null]>([
    artUrl,
    null,
  ]);
  const [frontSlot, setFrontSlot] = React.useState<0 | 1>(0);
  const frontSlotRef = React.useRef<0 | 1>(0);
  frontSlotRef.current = frontSlot;
  const slotOpacities = React.useRef<[Animated.Value, Animated.Value]>([
    new Animated.Value(artUrl ? 1 : 0),
    new Animated.Value(0),
  ]).current;
  const fadeAnimRef = React.useRef<Animated.CompositeAnimation | null>(null);
  const pendingLoadRef = React.useRef<{slot: 0 | 1; uri: string} | null>(null);

  const [failedArtUrls, setFailedArtUrls] = React.useState<Record<string, boolean>>(
    {},
  );
  const [containerSize, setContainerSize] = React.useState({width: 0, height: 0});
  const [aspectMap, setAspectMap] = React.useState<Record<string, number>>({});
  const latestArtUrlRef = React.useRef<string | null>(artUrl);
  latestArtUrlRef.current = artUrl;
  const lastItemIdRef = React.useRef<string>(activeItemId);
  const reduceMotionRef = React.useRef(false);
  const contentAnim = React.useRef(new Animated.Value(1)).current;
  const dragX = React.useRef(new Animated.Value(0)).current;
  const swipeDirRef = React.useRef<-1 | 0 | 1>(0);
  const safeIndexRef = React.useRef(safeIndex);
  safeIndexRef.current = safeIndex;
  const heroCountRef = React.useRef(heroItems.length);
  heroCountRef.current = heroItems.length;
  const isTvModeRef = React.useRef(isTvMode);
  isTvModeRef.current = isTvMode;
  const onSelectIndexRef = React.useRef(onSelectIndex);
  onSelectIndexRef.current = onSelectIndex;

  const panResponder = React.useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        !isTvModeRef.current &&
        heroCountRef.current > 1 &&
        Math.abs(gesture.dx) > 14 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.35,
      onPanResponderMove: (_, gesture) => {
        const damped = Math.max(-42, Math.min(42, gesture.dx * 0.25));
        dragX.setValue(damped);
      },
      onPanResponderRelease: (_, gesture) => {
        Animated.timing(dragX, {
          toValue: 0,
          duration: 160,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();

        const count = heroCountRef.current;
        if (count <= 1) {
          return;
        }
        if (gesture.dx <= -45 || gesture.vx <= -0.35) {
          swipeDirRef.current = 1;
          onSelectIndexRef.current((safeIndexRef.current + 1) % count);
        } else if (gesture.dx >= 45 || gesture.vx >= 0.35) {
          swipeDirRef.current = -1;
          onSelectIndexRef.current((safeIndexRef.current - 1 + count) % count);
        }
      },
      onPanResponderTerminate: () => {
        Animated.timing(dragX, {
          toValue: 0,
          duration: 160,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      },
    }),
  ).current;

  const handleAspectRatio = React.useCallback((uri: string, ratio: number) => {
    if (!uri || !Number.isFinite(ratio) || ratio <= 0) {
      return;
    }
    setAspectMap(prev =>
      prev[uri] && Math.abs(prev[uri] - ratio) < 0.01
        ? prev
        : {...prev, [uri]: ratio},
    );
  }, []);

  const handleContainerLayout = React.useCallback((e: any) => {
    const {width: w, height: h} = e?.nativeEvent?.layout || {};
    if (w > 0 && h > 0) {
      setContainerSize(prev =>
        prev.width === Math.round(w) && prev.height === Math.round(h)
          ? prev
          : {width: Math.round(w), height: Math.round(h)},
      );
    }
  }, []);

  const handleSlotError = React.useCallback((uri: string) => {
    setFailedArtUrls(prev => (prev[uri] ? prev : {...prev, [uri]: true}));
    setFetchedScreenshot(prev => (prev?.url === uri ? null : prev));
  }, []);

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
      fadeAnimRef.current?.stop();
    };
  }, []);

  const startFadeToSlot = React.useCallback(
    (slot: 0 | 1, uri: string) => {
      const prevFront: 0 | 1 = slot === 0 ? 1 : 0;
      fadeAnimRef.current?.stop();
      if (reduceMotionRef.current) {
        slotOpacities[slot].setValue(1);
        slotOpacities[prevFront].setValue(0);
        frontSlotRef.current = slot;
        setFrontSlot(slot);
        return;
      }
      const anim = Animated.timing(slotOpacities[slot], {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      fadeAnimRef.current = anim;
      anim.start(({finished}) => {
        if (finished && uri === latestArtUrlRef.current) {
          slotOpacities[prevFront].setValue(0);
          frontSlotRef.current = slot;
          setFrontSlot(slot);
        }
      });
    },
    [slotOpacities],
  );

  React.useEffect(() => {
    if (!artUrl || failedArtUrls[artUrl]) {
      return;
    }
    const curFront = frontSlotRef.current;
    const curFrontUri = slotUrisRef.current[curFront];
    if (curFrontUri === artUrl) {
      return;
    }
    if (!curFrontUri) {
      slotOpacities[curFront].setValue(1);
      const next: [string | null, string | null] =
        curFront === 0
          ? [artUrl, slotUrisRef.current[1]]
          : [slotUrisRef.current[0], artUrl];
      slotUrisRef.current = next;
      setSlotUris(next);
      return;
    }
    const backSlot: 0 | 1 = curFront === 0 ? 1 : 0;
    fadeAnimRef.current?.stop();
    slotOpacities[backSlot].setValue(0);
    // If backSlot already holds this exact URI, its bitmap is still decoded — crossfade immediately
    if (slotUrisRef.current[backSlot] === artUrl) {
      pendingLoadRef.current = null;
      startFadeToSlot(backSlot, artUrl);
      return;
    }
    pendingLoadRef.current = {slot: backSlot, uri: artUrl};
    const next: [string | null, string | null] =
      backSlot === 0
        ? [artUrl, slotUrisRef.current[1]]
        : [slotUrisRef.current[0], artUrl];
    slotUrisRef.current = next;
    setSlotUris(next);
  }, [artUrl, failedArtUrls, slotOpacities, startFadeToSlot]);

  const handleSlotLoad = React.useCallback(
    (slot: 0 | 1, uri: string, e: any) => {
      const src = e?.nativeEvent?.source;
      if (src?.width > 0 && src?.height > 0 && uri) {
        handleAspectRatio(uri, src.width / src.height);
      }
      const pending = pendingLoadRef.current;
      if (!pending || pending.slot !== slot || pending.uri !== uri) {
        return;
      }
      if (uri !== latestArtUrlRef.current) {
        return;
      }
      pendingLoadRef.current = null;
      startFadeToSlot(slot, uri);
    },
    [handleAspectRatio, startFadeToSlot],
  );

  React.useEffect(() => {
    const itemChanged = Boolean(
      activeItemId && activeItemId !== lastItemIdRef.current,
    );
    if (!itemChanged) {
      return;
    }
    lastItemIdRef.current = activeItemId;

    if (reduceMotionRef.current) {
      contentAnim.setValue(1);
      return;
    }

    contentAnim.setValue(0);
    Animated.timing(contentAnim, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      swipeDirRef.current = 0;
    });
  }, [activeItemId, contentAnim]);

  const slot0FrameStyle = React.useMemo(
    () =>
      getHeroImageFrame(
        containerSize.width,
        containerSize.height,
        (slotUris[0] && aspectMap[slotUris[0]]) || DEFAULT_HERO_ASPECT,
      ),
    [containerSize.width, containerSize.height, slotUris, aspectMap],
  );
  const slot1FrameStyle = React.useMemo(
    () =>
      getHeroImageFrame(
        containerSize.width,
        containerSize.height,
        (slotUris[1] && aspectMap[slotUris[1]]) || DEFAULT_HERO_ASPECT,
      ),
    [containerSize.width, containerSize.height, slotUris, aspectMap],
  );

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
  const fadeBg = isTvMode
    ? isLight
      ? '#FCFBFF'
      : '#10121B'
    : isLight
    ? '#F5F4FB'
    : '#141622';

  return (
    <View
      style={[
        styles.outerWrap,
        {
          height,
        },
      ]}>
    <View
      {...(isTvMode ? {} : panResponder.panHandlers)}
      onLayout={handleContainerLayout}
      style={[
        styles.container,
        {
          height,
          backgroundColor: fadeBg,
        },
      ]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {([0, 1] as const).map(slot => {
          const uri = slotUris[slot];
          if (!uri) {
            return null;
          }
          const frameStyle = slot === 0 ? slot0FrameStyle : slot1FrameStyle;
          return (
            <Animated.Image
              key={`hero_slot_${slot}`}
              source={{uri, cache: 'force-cache'}}
              style={[
                frameStyle || styles.heroImage,
                {
                  opacity: slotOpacities[slot],
                  zIndex: slot === frontSlot ? 1 : 2,
                },
              ]}
              resizeMode="cover"
              resizeMethod="resize"
              fadeDuration={0}
              onLoad={e => handleSlotLoad(slot, uri, e)}
              onError={() => handleSlotError(uri)}
            />
          );
        })}
      </View>

      {/* Full-width cinematic gradients: keep center & right artwork vibrant while fading cleanly behind text */}
      <View
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        renderToHardwareTextureAndroid={true}>
        <Svg
          width="100%"
          height="100%"
          style={StyleSheet.absoluteFill}
          pointerEvents="none">
          <Defs>
            {!portrait && (
              <LinearGradient id="heroHoriz" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={fadeBg} stopOpacity={isLight ? '0.92' : '0.94'} />
                <Stop offset="0.28" stopColor={fadeBg} stopOpacity={isLight ? '0.68' : '0.72'} />
                <Stop offset="0.54" stopColor={fadeBg} stopOpacity={isLight ? '0.14' : '0.20'} />
                <Stop offset="0.86" stopColor={fadeBg} stopOpacity="0" />
                <Stop offset="1" stopColor={fadeBg} stopOpacity={isLight ? '0.08' : '0.22'} />
              </LinearGradient>
            )}
            {portrait ? (
              <LinearGradient id="heroPortraitVert" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000000" stopOpacity="0.58" />
                <Stop offset="0.22" stopColor="#000000" stopOpacity="0.08" />
                <Stop offset="0.38" stopColor={fadeBg} stopOpacity="0" />
                <Stop offset="0.58" stopColor={fadeBg} stopOpacity={isLight ? '0.42' : '0.38'} />
                <Stop offset="0.76" stopColor={fadeBg} stopOpacity={isLight ? '0.82' : '0.78'} />
                <Stop offset="0.90" stopColor={fadeBg} stopOpacity={isLight ? '0.96' : '0.95'} />
                <Stop offset="1" stopColor={fadeBg} stopOpacity="1" />
              </LinearGradient>
            ) : (
              <LinearGradient id="heroVert" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000000" stopOpacity="0.62" />
                <Stop offset="0.24" stopColor="#000000" stopOpacity="0.14" />
                <Stop offset="0.42" stopColor={fadeBg} stopOpacity="0" />
                <Stop offset="0.68" stopColor={fadeBg} stopOpacity={isLight ? '0.44' : '0.42'} />
                <Stop offset="0.88" stopColor={fadeBg} stopOpacity={isLight ? '0.88' : '0.86'} />
                <Stop offset="1" stopColor={fadeBg} stopOpacity="1" />
              </LinearGradient>
            )}
          </Defs>
          {!portrait && <Rect width="100%" height="100%" fill="url(#heroHoriz)" />}
          <Rect
            width="100%"
            height="100%"
            fill={portrait ? 'url(#heroPortraitVert)' : 'url(#heroVert)'}
          />
        </Svg>
      </View>

      <View
        style={[
          styles.contentOverlay,
          portrait && styles.contentOverlayPortrait,
          {
            paddingHorizontal: paddingH,
            paddingBottom: portrait ? 14 : isTvMode ? 24 : compact ? 10 : 18,
          },
        ]}>
        <Animated.View
          style={[
            styles.textBlock,
            compact && styles.textBlockCompact,
            portrait && styles.textBlockPortrait,
            {
              opacity: contentAnim,
              transform: isTvMode
                ? [
                    {
                      translateY: contentAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [6, 0],
                      }),
                    },
                  ]
                : [
                    {
                      translateX: Animated.add(
                        dragX,
                        contentAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [swipeDirRef.current * 14, 0],
                        }),
                      ),
                    },
                    {
                      translateY: contentAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [swipeDirRef.current === 0 ? 6 : 0, 0],
                      }),
                    },
                  ],
            },
          ]}>
          <Pressable onPress={() => onOpenDetail(activeItem)}>
            <Text
              numberOfLines={portrait || isTvMode ? 2 : 1}
              style={[
                styles.title,
                compact && styles.titleCompact,
                portrait && styles.titlePortrait,
                isTvMode && styles.titleTv,
                isLight && styles.titleLight,
              ]}>
              {title}
            </Text>
          </Pressable>

          {!portrait && publisher && !compact ? (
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

          {(categories.length > 0 || ((compact || portrait) && publisher)) && (
            <View style={styles.genreRow}>
              {(compact || portrait) && publisher ? (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.publisherCompact,
                    portrait && styles.publisherPortrait,
                    isLight && styles.publisherLight,
                  ]}>
                  {publisher}
                </Text>
              ) : null}
              {categories.slice(0, 2).map(cat => (
                <View
                  key={cat}
                  style={[
                    styles.genrePill,
                    (compact || portrait) && styles.genrePillCompact,
                    isLight && styles.genrePillLight,
                  ]}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.genreText,
                      (compact || portrait) && styles.genreTextCompact,
                      isTvMode && styles.genreTextTv,
                      isLight && styles.genreTextLight,
                    ]}>
                    {cat}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {!portrait && description && (!compact || height >= 152) ? (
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

          <View
            style={[
              styles.actionsRow,
              compact && styles.actionsRowCompact,
              portrait && styles.actionsRowPortrait,
            ]}>
            <View style={styles.actionsButtonsGroup}>
              <Pressable
                focusable={true}
                onPress={() => onPlay(activeItem)}
                style={({pressed, focused}: any) => [
                  styles.playCta,
                  compact && styles.playCtaCompact,
                  portrait && styles.playCtaPortrait,
                  isTvMode && styles.playCtaTv,
                  {backgroundColor: accentColor},
                  isLight && styles.playCtaLight,
                  (focused || (isGamepadActive && focusedAction === 'play')) && [
                    styles.ctaFocused,
                    {borderColor: isLight ? '#111827' : '#FFFFFF'},
                  ],
                  pressed && styles.pressed,
                ]}>
                <Icon
                  source="play"
                  size={isTvMode ? 22 : portrait ? 18 : compact ? 16 : 19}
                  color="#FFFFFF"
                />
                <Text
                  style={[
                    styles.playCtaText,
                    compact && styles.playCtaTextCompact,
                    portrait && styles.playCtaTextPortrait,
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
                  portrait && styles.starButtonPortrait,
                  isTvMode && styles.starButtonTv,
                  isLight && styles.starButtonLight,
                  (focused || (isGamepadActive && focusedAction === 'star')) && [
                    styles.starButtonFocused,
                    {borderColor: isLight ? accentColor : '#FFFFFF'},
                  ],
                  pressed && styles.pressed,
                ]}>
                <Icon
                  source={starred ? 'bookmark' : 'bookmark-outline'}
                  size={isTvMode ? 22 : portrait ? 19 : compact ? 16 : 20}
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

            {portrait && heroItems.length > 1 && (
              <View
                style={[
                  styles.dotsPillTrack,
                  isLight && styles.dotsPillTrackLight,
                ]}>
                {heroItems.map((item, idx) => {
                  const isActiveDot = idx === activeDotIndex;
                  const key =
                    item.productId || item.XCloudTitleId || item.titleId || idx;
                  return (
                    <Pressable
                      key={String(key)}
                      onPress={() => {
                        swipeDirRef.current = idx > safeIndex ? 1 : -1;
                        onSelectIndex(idx);
                      }}
                      hitSlop={{top: 10, bottom: 10, left: 6, right: 6}}
                      style={[
                        styles.dot,
                        isActiveDot
                          ? [styles.dotActivePortrait, {backgroundColor: accentColor}]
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
        </Animated.View>

        {!portrait && heroItems.length > 1 && (
          <View
            style={[
              styles.dotsPillTrack,
              styles.dotsPillTrackLandscape,
              isLight && styles.dotsPillTrackLight,
            ]}>
            {heroItems.map((item, idx) => {
              const isActiveDot = idx === activeDotIndex;
              const key =
                item.productId || item.XCloudTitleId || item.titleId || idx;
              return (
                <Pressable
                  key={String(key)}
                  onPress={() => {
                    swipeDirRef.current = idx > safeIndex ? 1 : -1;
                    onSelectIndex(idx);
                  }}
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
      {!isTvMode && (
        <View
          pointerEvents="none"
          renderToHardwareTextureAndroid={true}
          style={styles.portraitBottomFeather}>
          <Svg width="100%" height="100%" pointerEvents="none">
            <Defs>
              <LinearGradient id="heroBottomFeather" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={fadeBg} stopOpacity="1" />
                <Stop offset="0.45" stopColor={fadeBg} stopOpacity="0.45" />
                <Stop offset="1" stopColor={fadeBg} stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#heroBottomFeather)" />
          </Svg>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrap: {
    width: '100%',
    position: 'relative',
    overflow: 'visible',
  },
  portraitBottomFeather: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -36,
    height: 36,
    zIndex: 0,
  },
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
  contentOverlayPortrait: {
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'flex-end',
    width: '100%',
    gap: 0,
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
  textBlockPortrait: {
    flex: 0,
    width: '100%',
    maxWidth: '100%',
    gap: 5,
  },
  publisherPortrait: {
    fontSize: 12,
  },
  title: {
    color: CLOUD_PALETTE.textPrimary,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.4,
    lineHeight: 38,
  },
  titleCompact: {
    fontSize: 21,
    lineHeight: 25,
    letterSpacing: 0,
  },
  titlePortrait: {
    fontSize: 24,
    lineHeight: 29,
    letterSpacing: -0.3,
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
  actionsRowPortrait: {
    justifyContent: 'space-between',
    marginTop: 10,
  },
  actionsButtonsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
    elevation: 0,
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.12,
    shadowRadius: 3,
  },
  playCtaPortrait: {
    height: 40,
    paddingHorizontal: 20,
    borderRadius: 20,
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
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  playCtaTextPortrait: {
    fontSize: 13.5,
  },
  playCtaTextCompact: {
    fontSize: 12,
  },
  playCtaTextTv: {
    fontSize: 16,
  },
  ctaFocused: {
    borderColor: '#FFFFFF',
    transform: [{scale: 1.02}],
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
  starButtonPortrait: {
    width: 40,
    height: 40,
    borderRadius: 20,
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
    borderWidth: 2,
    transform: [{scale: 1.02}],
  },
  dotsPillTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 12, 18, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  dotsPillTrackLandscape: {
    marginBottom: 4,
  },
  dotsPillTrackLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderColor: 'rgba(17, 24, 39, 0.12)',
  },
  dot: {
    height: 5,
    borderRadius: 2.5,
  },
  dotActive: {
    width: 20,
  },
  dotActivePortrait: {
    width: 18,
  },
  dotInactive: {
    width: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.36)',
  },
  dotInactiveLight: {
    width: 5,
    backgroundColor: 'rgba(17, 24, 39, 0.28)',
  },
  pressed: {
    opacity: 0.82,
    transform: [{scale: 0.97}],
  },
});

export default React.memo(CloudHeroBanner);
