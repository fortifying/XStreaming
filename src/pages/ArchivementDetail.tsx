import React from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {Icon, Menu, useTheme} from 'react-native-paper';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTranslation} from 'react-i18next';
import {useSelector} from 'react-redux';
import WebApi from '../web';
import {detailArtwork, type AchievementDetail} from '../web/achievements';
import useAchievementPages from '../utils/useAchievementPages';
import AchievementImage from '../components/AchievementImage';
import ArchivementItem, {
  getAchievementProgress,
  getAchievementScore,
} from '../components/ArchivementItem';
import {
  useGamepadActiveState,
  useGamepadNavigation,
} from '../utils/useGamepadNavigation';
import GamepadFooterHints, {
  GamepadHintItem,
} from '../components/GamepadFooterHints';

const achievementDetailCache = new Map<string, AchievementDetail[]>();
const achievementArtworkCache = new Map<string, string[]>();

type DetailFilter = 'all' | 'unlocked' | 'lock';
type DetailSort = 'xbox' | 'recent' | 'points' | 'progress' | 'name';

const FILTER_ORDER: DetailFilter[] = ['all', 'unlocked', 'lock'];
const achievementKey = (item: AchievementDetail) => item.id;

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

function ArchivementDetail({navigation, route}: any) {
  const {t} = useTranslation();
  const theme = useTheme();
  const isLight = !theme.dark;
  const insets = useSafeAreaInsets();
  const {width, height} = useWindowDimensions();
  const isTv = Platform.isTV;
  const isLandscape = width > height;
  const numColumns = isTv || width >= 760 ? 2 : 1;

  const primaryColor = theme.colors.primary;
  const onPrimaryColor = theme.colors.onPrimary || '#FFFFFF';
  const surfaceColor = isLight
    ? theme.colors.elevation?.level1 || theme.colors.surface
    : theme.colors.elevation?.level2 || theme.colors.surfaceVariant;
  const textPrimary = theme.colors.onBackground;
  const textMuted = theme.colors.onSurfaceVariant;
  const borderColor = withAlpha(
    theme.colors.onBackground,
    isLight ? 0.1 : 0.08,
  );
  const trackColor = withAlpha(
    theme.colors.onBackground,
    isLight ? 0.1 : 0.12,
  );
  const activeTabBg = withAlpha(primaryColor, isLight ? 0.14 : 0.2);
  const activeTabBorder = withAlpha(primaryColor, isLight ? 0.35 : 0.42);

  const titleId = String(route.params?.titleId || '');
  const gameTitle =
    route.params?.name || t('Achivements', {defaultValue: 'Achievements'});
  const paramArtwork: string[] | undefined = Array.isArray(
    route.params?.artwork,
  )
    ? route.params.artwork
    : undefined;
  const routeCurrentGs = Number(route.params?.currentGamerscore);
  const routeMaxGs = Number(route.params?.maxGamerscore);

  const webToken = useSelector((state: any) => state.webToken);
  const webApi = React.useMemo(() => new WebApi(webToken), [webToken]);

  const fetchPage = React.useCallback(
    (cursor: string | undefined, signal: AbortSignal) =>
      titleId
        ? webApi.getAchievementDetails(titleId, cursor, signal)
        : Promise.resolve({items: []}),
    [webApi, titleId],
  );
  const {items, loading, refreshing, error, hasMore, load} =
    useAchievementPages(fetchPage, achievementKey);

  React.useEffect(() => {
    if (titleId && items.length > 0) {
      achievementDetailCache.set(titleId, items);
    }
  }, [titleId, items]);

  const activeDetails = React.useMemo(
    () =>
      items.length > 0
        ? items
        : (titleId && achievementDetailCache.get(titleId)) || [],
    [items, titleId],
  );

  const [loadedArtwork, setLoadedArtwork] = React.useState<string[]>(
    () => paramArtwork || (titleId && achievementArtworkCache.get(titleId)) || [],
  );
  const [refreshCount, setRefreshCount] = React.useState(0);
  const [current, setCurrent] = React.useState<DetailFilter>('all');
  const [sortBy, setSortBy] = React.useState<DetailSort>('xbox');
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [menuVisible, setMenuVisible] = React.useState(false);
  const [menuFocusedIndex, setMenuFocusedIndex] = React.useState(0);
  const [isGamepadActive, setIsGamepadActive] = useGamepadActiveState();
  const [focusedIndex, setFocusedIndex] = React.useState(0);

  const flatListRef = React.useRef<FlatList>(null);
  const searchInputRef = React.useRef<TextInput>(null);

  React.useLayoutEffect(() => {
    navigation.setOptions?.({headerShown: false});
  }, [navigation]);

  React.useEffect(() => {
    if (paramArtwork && paramArtwork.length > 0 && titleId) {
      achievementArtworkCache.set(titleId, paramArtwork);
      setLoadedArtwork(paramArtwork);
    }
  }, [paramArtwork, titleId]);

  React.useEffect(() => {
    if (!titleId || (paramArtwork && paramArtwork.length > 0 && refreshCount === 0)) {
      return;
    }
    const controller = new AbortController();
    const {signal} = controller;
    webApi
      .getAchievementArtwork(signal)
      .then(titles => {
        if (!signal.aborted) {
          const urls = detailArtwork(titles.get(titleId));
          if (urls.length > 0) {
            achievementArtworkCache.set(titleId, urls);
            setLoadedArtwork(urls);
          }
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [titleId, paramArtwork, refreshCount, webApi]);

  React.useEffect(() => {
    if (searchOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
    }
  }, [searchOpen]);

  const mappedItems = React.useMemo(
    () =>
      activeDetails.map(item => ({
        id: item.id,
        name: item.hidden
          ? t('Secret achievement', {defaultValue: 'Secret achievement'})
          : item.name ??
            t('Unnamed achievement', {defaultValue: 'Unnamed achievement'}),
        description: item.hidden
          ? t('Unlock this achievement to reveal its details', {
              defaultValue: 'Unlock this achievement to reveal its details',
            })
          : item.description ?? '',
        isSecret: item.hidden,
        progressState: item.unlocked ? 'Achieved' : 'NotStarted',
        unlockedAt: item.unlockedAt ?? 0,
        progression: {
          timeUnlocked: item.unlockedAt
            ? new Date(item.unlockedAt).toISOString()
            : undefined,
          requirements: item.progress ? [item.progress] : [],
        },
        rewards:
          item.gamerscore !== undefined
            ? [{type: 'Gamerscore', value: item.gamerscore}]
            : [],
        mediaAssets: item.image ? [{type: 'Icon', url: item.image}] : [],
      })),
    [activeDetails, t],
  );

  const stats = React.useMemo(() => {
    let unlocked = 0;
    let earnedGs = 0;
    let totalGs = 0;
    for (const item of mappedItems) {
      const gs = getAchievementScore(item);
      totalGs += gs;
      if (item.progressState === 'Achieved') {
        unlocked += 1;
        earnedGs += gs;
      }
    }
    const finalEarned =
      Number.isFinite(routeCurrentGs) && routeCurrentGs > earnedGs
        ? routeCurrentGs
        : earnedGs;
    const finalTotal =
      Number.isFinite(routeMaxGs) && routeMaxGs > totalGs
        ? routeMaxGs
        : totalGs;
    return {
      all: mappedItems.length,
      unlocked,
      lock: mappedItems.length - unlocked,
      earnedGs: finalEarned,
      totalGs: finalTotal,
      percent: finalTotal > 0 ? Math.floor((finalEarned / finalTotal) * 100) : 0,
    };
  }, [mappedItems, routeCurrentGs, routeMaxGs]);

  const showArchivements = React.useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    const filtered = mappedItems.filter(item => {
      const achieved = item.progressState === 'Achieved';
      if (current === 'unlocked' && !achieved) {
        return false;
      }
      if (current === 'lock' && achieved) {
        return false;
      }
      if (query) {
        const name = String(item.name || '').toLocaleLowerCase();
        const desc = String(item.description || '').toLocaleLowerCase();
        return name.includes(query) || desc.includes(query);
      }
      return true;
    });

    if (sortBy === 'xbox') {
      return filtered;
    }
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      const nameCmp = String(a.name || '').localeCompare(String(b.name || ''));
      if (sortBy === 'recent') {
        return (b.unlockedAt || 0) - (a.unlockedAt || 0) || nameCmp;
      }
      if (sortBy === 'points') {
        return getAchievementScore(b) - getAchievementScore(a) || nameCmp;
      }
      if (sortBy === 'progress') {
        return getAchievementProgress(b) - getAchievementProgress(a) || nameCmp;
      }
      return nameCmp;
    });
    return sorted;
  }, [mappedItems, current, searchQuery, sortBy]);

  React.useEffect(() => {
    setFocusedIndex(0);
  }, [current, searchQuery, sortBy]);

  React.useEffect(() => {
    if (showArchivements.length === 0) {
      return;
    }
    setFocusedIndex(prev => Math.min(prev, showArchivements.length - 1));
  }, [showArchivements.length]);

  const handleRefresh = React.useCallback(() => {
    load(false, true);
    setRefreshCount(count => count + 1);
  }, [load]);

  const handleRetry = React.useCallback(() => {
    load(hasMore);
  }, [load, hasMore]);

  const cycleFilter = React.useCallback((delta: number) => {
    setCurrent(prev => {
      const idx = FILTER_ORDER.indexOf(prev);
      const nextIdx = (idx + delta + FILTER_ORDER.length) % FILTER_ORDER.length;
      return FILTER_ORDER[nextIdx];
    });
  }, []);

  const closeOverlayOrGoBack = React.useCallback(() => {
    if (menuVisible) {
      setMenuVisible(false);
      return true;
    }
    if (searchOpen) {
      setSearchOpen(false);
      setSearchQuery('');
      return true;
    }
    navigation.goBack?.();
    return true;
  }, [menuVisible, searchOpen, navigation]);

  React.useEffect(() => {
    const sub = BackHandler.addEventListener(
      'hardwareBackPress',
      closeOverlayOrGoBack,
    );
    return () => sub.remove();
  }, [closeOverlayOrGoBack]);

  const menuItemCount = 6;
  const executeMenuAction = React.useCallback(
    (index: number) => {
      setMenuVisible(false);
      if (index === 0) {
        handleRefresh();
      } else if (index === 1) {
        setSortBy('xbox');
      } else if (index === 2) {
        setSortBy('recent');
      } else if (index === 3) {
        setSortBy('points');
      } else if (index === 4) {
        setSortBy('progress');
      } else if (index === 5) {
        setSortBy('name');
      }
    },
    [handleRefresh],
  );

  useGamepadNavigation({
    onUp: () => {
      if (menuVisible) {
        setMenuFocusedIndex(prev => (prev - 1 + menuItemCount) % menuItemCount);
        return;
      }
      setFocusedIndex(prev => Math.max(0, prev - numColumns));
    },
    onDown: () => {
      if (menuVisible) {
        setMenuFocusedIndex(prev => (prev + 1) % menuItemCount);
        return;
      }
      setFocusedIndex(prev =>
        Math.min(Math.max(0, showArchivements.length - 1), prev + numColumns),
      );
    },
    onLeft: () => {
      if (menuVisible) {
        return;
      }
      if (numColumns > 1) {
        setFocusedIndex(prev => Math.max(0, prev - 1));
      } else {
        cycleFilter(-1);
      }
    },
    onRight: () => {
      if (menuVisible) {
        return;
      }
      if (numColumns > 1) {
        setFocusedIndex(prev =>
          Math.min(Math.max(0, showArchivements.length - 1), prev + 1),
        );
      } else {
        cycleFilter(1);
      }
    },
    onLB: () => {
      if (menuVisible) {
        return;
      }
      cycleFilter(-1);
    },
    onRB: () => {
      if (menuVisible) {
        return;
      }
      cycleFilter(1);
    },
    onLT: () => {
      if (menuVisible) {
        return;
      }
      setFocusedIndex(prev => Math.max(0, prev - 5 * numColumns));
    },
    onRT: () => {
      if (menuVisible) {
        return;
      }
      setFocusedIndex(prev =>
        Math.min(
          Math.max(0, showArchivements.length - 1),
          prev + 5 * numColumns,
        ),
      );
    },
    onRightStickUp: () => {
      if (menuVisible) {
        return;
      }
      setFocusedIndex(prev => Math.max(0, prev - 2 * numColumns));
    },
    onRightStickDown: () => {
      if (menuVisible) {
        return;
      }
      setFocusedIndex(prev =>
        Math.min(
          Math.max(0, showArchivements.length - 1),
          prev + 2 * numColumns,
        ),
      );
    },
    onActionY: () => {
      if (menuVisible) {
        return;
      }
      setSearchOpen(prev => {
        if (prev) {
          setSearchQuery('');
        }
        return !prev;
      });
    },
    onMenu: () => {
      setMenuVisible(prev => {
        if (!prev) {
          setMenuFocusedIndex(0);
        }
        return !prev;
      });
    },
    onSelect: () => {
      if (menuVisible) {
        executeMenuAction(menuFocusedIndex);
      }
    },
    onBack: closeOverlayOrGoBack,
  });

  React.useEffect(() => {
    if (
      (isGamepadActive || isTv) &&
      showArchivements.length > 0 &&
      focusedIndex >= 0
    ) {
      const rowIdx = Math.floor(focusedIndex / numColumns);
      try {
        flatListRef.current?.scrollToIndex({
          index: rowIdx,
          animated: true,
          viewPosition: 0.35,
        });
      } catch {
        // Handled by onScrollToIndexFailed
      }
    }
  }, [focusedIndex, isGamepadActive, isTv, showArchivements.length, numColumns]);

  const handlePressItem = React.useCallback((index: number) => {
    setFocusedIndex(index);
  }, []);

  const renderAchievementItem = React.useCallback(
    ({item, index}: {item: any; index: number}) => {
      const isFocused = (isGamepadActive || isTv) && focusedIndex === index;
      return (
        <View style={numColumns > 1 ? styles.gridItemWrap : undefined}>
          <ArchivementItem
            item={item}
            index={index}
            isFocused={isFocused}
            isTv={isTv}
            surfaceColor={surfaceColor}
            textPrimary={textPrimary}
            textMuted={textMuted}
            borderColor={borderColor}
            primaryColor={primaryColor}
            trackColor={trackColor}
            onPressIndex={handlePressItem}
          />
        </View>
      );
    },
    [
      isGamepadActive,
      isTv,
      focusedIndex,
      numColumns,
      surfaceColor,
      textPrimary,
      textMuted,
      borderColor,
      primaryColor,
      trackColor,
      handlePressItem,
    ],
  );

  const hints = React.useMemo<GamepadHintItem[]>(
    () => [
      {button: 'LB', label: t('Filter', {defaultValue: 'Filter'})},
      {button: 'Y', label: t('Search', {defaultValue: 'Search'})},
      {button: 'MENU', label: t('More', {defaultValue: 'More'})},
      {button: 'B', label: t('Back', {defaultValue: 'Back'})},
    ],
    [t],
  );

  const horizontalPadding = isTv ? 28 : isLandscape ? 20 : 16;

  const filterTabs: Array<{
    key: DetailFilter;
    label: string;
    count: number;
  }> = [
    {key: 'all', label: t('All', {defaultValue: 'All'}), count: stats.all},
    {
      key: 'unlocked',
      label: t('Unlocked', {defaultValue: 'Unlocked'}),
      count: stats.unlocked,
    },
    {key: 'lock', label: t('Lock', {defaultValue: 'Locked'}), count: stats.lock},
  ];

  const emptyMessage = searchQuery.trim()
    ? t('No matching achievements', {
        defaultValue: 'No matching achievements found.',
      })
    : current === 'unlocked'
    ? t('No unlocked achievements yet.', {
        defaultValue: 'No unlocked achievements yet.',
      })
    : current === 'lock'
    ? t('No locked achievements left.', {
        defaultValue: 'No locked achievements left.',
      })
    : t('No achievements found.', {defaultValue: 'No achievements found.'});

  const renderListHeader = () => {
    const showBanner = loadedArtwork.length > 0 && !searchQuery.trim();
    const showLoadingMore = loading && hasMore;
    const showInlineError = error && mappedItems.length > 0;
    if (!showBanner && !showLoadingMore && !showInlineError) {
      return null;
    }
    return (
      <View style={styles.listHeaderWrap}>
        {showBanner && (
          <View
            style={[
              styles.bannerCard,
              isLandscape && styles.bannerCardCompact,
              {borderColor},
            ]}>
            <AchievementImage
              uris={loadedArtwork}
              icon="trophy-outline"
              revision={refreshCount}
            />
            <View
              style={[
                styles.bannerShade,
                isLandscape && styles.bannerShadeCompact,
              ]}>
              <View style={styles.bannerTopRow}>
                <Text numberOfLines={1} style={styles.bannerTitle}>
                  {gameTitle}
                </Text>
                <Text style={styles.bannerPercent}>{stats.percent}%</Text>
              </View>
              <View style={styles.bannerMetaRow}>
                <Text numberOfLines={1} style={styles.bannerMeta}>
                  {stats.unlocked.toLocaleString()} /{' '}
                  {stats.all.toLocaleString()}{' '}
                  {t('Unlocked', {defaultValue: 'Unlocked'})}
                </Text>
                <Text numberOfLines={1} style={styles.bannerMeta}>
                  {stats.earnedGs.toLocaleString()} /{' '}
                  {stats.totalGs.toLocaleString()} G
                </Text>
              </View>
              <View style={styles.bannerTrack}>
                <View
                  style={[
                    styles.bannerFill,
                    {
                      width: `${stats.percent}%`,
                      backgroundColor: primaryColor,
                    },
                  ]}
                />
              </View>
            </View>
          </View>
        )}

        {showLoadingMore && (
          <View
            style={[
              styles.inlineStatusBar,
              {backgroundColor: surfaceColor, borderColor},
            ]}>
            <ActivityIndicator size="small" color={primaryColor} />
            <Text style={[styles.inlineStatusText, {color: textMuted}]}>
              {t('Loading remaining achievements', {
                defaultValue: 'Loading remaining achievements',
              })}
            </Text>
          </View>
        )}

        {showInlineError && (
          <Pressable
            onPress={handleRetry}
            style={[
              styles.inlineStatusBar,
              {backgroundColor: surfaceColor, borderColor},
            ]}>
            <Icon source="alert-circle-outline" size={16} color={textMuted} />
            <Text
              numberOfLines={1}
              style={[styles.inlineStatusText, {color: textMuted}]}>
              {t('Could not refresh achievements', {
                defaultValue: 'Could not refresh achievements',
              })}
            </Text>
            <Text style={[styles.inlineRetryText, {color: primaryColor}]}>
              {t('Retry', {defaultValue: 'Retry'})}
            </Text>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: 'transparent',
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
      onTouchStart={() => {
        if (!isTv) {
          setIsGamepadActive(false);
        }
      }}>
      <StatusBar
        barStyle={isLight ? 'dark-content' : 'light-content'}
        backgroundColor="transparent"
        translucent={true}
      />

      {/* Header */}
      <View
        style={[
          styles.header,
          {paddingHorizontal: horizontalPadding},
          isLandscape && styles.headerCompact,
        ]}>
        <View style={styles.headerLeft}>
          <Pressable
            focusable={true}
            accessibilityRole="button"
            accessibilityLabel={t('Back', {defaultValue: 'Back'})}
            onPress={closeOverlayOrGoBack}
            hitSlop={8}
            style={({pressed}) => [
              styles.iconBtn,
              pressed && {backgroundColor: withAlpha(textPrimary, 0.08)},
            ]}>
            <Icon source="arrow-left" size={22} color={textPrimary} />
          </Pressable>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[
              styles.headerTitle,
              {color: textPrimary},
              isTv && styles.headerTitleTv,
            ]}>
            {gameTitle}
          </Text>
        </View>

        <View style={styles.headerRight}>
          <Pressable
            focusable={true}
            accessibilityRole="button"
            accessibilityLabel={t('Search', {defaultValue: 'Search'})}
            onPress={() => {
              setSearchOpen(prev => {
                if (prev) {
                  setSearchQuery('');
                }
                return !prev;
              });
            }}
            hitSlop={8}
            style={({pressed}) => [
              styles.iconBtn,
              searchOpen && {backgroundColor: activeTabBg},
              pressed && {backgroundColor: withAlpha(textPrimary, 0.08)},
            ]}>
            <Icon
              source={searchOpen ? 'close' : 'magnify'}
              size={22}
              color={searchOpen ? primaryColor : textPrimary}
            />
          </Pressable>

          <Menu
            visible={menuVisible}
            onDismiss={() => setMenuVisible(false)}
            anchorPosition="bottom"
            style={styles.menuAnchor}
            contentStyle={[
              styles.menuContent,
              {backgroundColor: surfaceColor, borderColor},
            ]}
            anchor={
              <Pressable
                focusable={true}
                accessibilityRole="button"
                accessibilityLabel={t('More', {defaultValue: 'More'})}
                onPress={() => {
                  setMenuFocusedIndex(0);
                  setMenuVisible(true);
                }}
                hitSlop={8}
                style={({pressed}) => [
                  styles.iconBtn,
                  pressed && {backgroundColor: withAlpha(textPrimary, 0.08)},
                ]}>
                <Icon source="dots-vertical" size={22} color={textPrimary} />
              </Pressable>
            }>
            <Menu.Item
              leadingIcon="refresh"
              title={t('Refresh', {defaultValue: 'Refresh'})}
              titleStyle={{color: textPrimary}}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 0
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(0)}
            />
            <Menu.Item
              leadingIcon={sortBy === 'xbox' ? 'check' : 'format-list-bulleted'}
              title={`${t('Sort', {defaultValue: 'Sort'})}: ${t('Xbox order', {
                defaultValue: 'Xbox',
              })}`}
              titleStyle={{
                color: sortBy === 'xbox' ? primaryColor : textPrimary,
              }}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 1
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(1)}
            />
            <Menu.Item
              leadingIcon={sortBy === 'recent' ? 'check' : 'clock-outline'}
              title={`${t('Sort', {defaultValue: 'Sort'})}: ${t('Last unlock', {
                defaultValue: 'Recent',
              })}`}
              titleStyle={{
                color: sortBy === 'recent' ? primaryColor : textPrimary,
              }}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 2
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(2)}
            />
            <Menu.Item
              leadingIcon={
                sortBy === 'points' ? 'check' : 'alpha-g-circle-outline'
              }
              title={`${t('Sort', {defaultValue: 'Sort'})}: ${t('Gamerscore', {
                defaultValue: 'Gamerscore',
              })}`}
              titleStyle={{
                color: sortBy === 'points' ? primaryColor : textPrimary,
              }}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 3
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(3)}
            />
            <Menu.Item
              leadingIcon={sortBy === 'progress' ? 'check' : 'percent-outline'}
              title={t('Sort: Progress', {defaultValue: 'Sort: Progress'})}
              titleStyle={{
                color: sortBy === 'progress' ? primaryColor : textPrimary,
              }}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 4
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(4)}
            />
            <Menu.Item
              leadingIcon={
                sortBy === 'name' ? 'check' : 'sort-alphabetical-variant'
              }
              title={`${t('Sort', {defaultValue: 'Sort'})}: ${t('Title A–Z', {
                defaultValue: 'Name',
              })}`}
              titleStyle={{
                color: sortBy === 'name' ? primaryColor : textPrimary,
              }}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 5
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(5)}
            />
          </Menu>
        </View>
      </View>

      {/* Expandable Search Bar */}
      {searchOpen && (
        <View
          style={[styles.searchWrap, {paddingHorizontal: horizontalPadding}]}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: surfaceColor,
                borderColor: withAlpha(primaryColor, 0.45),
              },
            ]}>
            <Icon source="magnify" size={18} color={textMuted} />
            <TextInput
              ref={searchInputRef}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t('Search achievements', {
                defaultValue: 'Search achievements',
              })}
              placeholderTextColor={textMuted}
              style={[styles.searchInput, {color: textPrimary}]}
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
            />
            {searchQuery.length > 0 && (
              <Pressable
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('Clear', {defaultValue: 'Clear'})}
                onPress={() => setSearchQuery('')}>
                <Icon source="close-circle" size={18} color={textMuted} />
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Filter Tabs */}
      <View
        style={[
          styles.filterRow,
          {paddingHorizontal: horizontalPadding},
          isLandscape && styles.filterRowCompact,
        ]}>
        {(isGamepadActive || isTv) && (
          <View
            style={[
              styles.shoulderBadge,
              {backgroundColor: withAlpha(textPrimary, 0.12)},
            ]}>
            <Text style={[styles.shoulderBadgeText, {color: textPrimary}]}>
              LB
            </Text>
          </View>
        )}

        {filterTabs.map(tab => {
          const isActive = current === tab.key;
          return (
            <Pressable
              key={tab.key}
              focusable={true}
              accessibilityRole="tab"
              accessibilityState={{selected: isActive}}
              onPress={() => setCurrent(tab.key)}
              style={({pressed}) => [
                styles.filterTab,
                isActive && {
                  backgroundColor: activeTabBg,
                  borderColor: activeTabBorder,
                  borderWidth: 1,
                },
                pressed && styles.cardPressed,
              ]}>
              <Text
                style={[
                  styles.filterTabText,
                  {
                    color: isActive ? primaryColor : textMuted,
                    fontWeight: isActive ? '600' : '500',
                  },
                ]}>
                {tab.label}
              </Text>
              <Text
                style={[
                  styles.filterTabCount,
                  {
                    color: isActive ? primaryColor : textMuted,
                    fontWeight: isActive ? '600' : '500',
                  },
                ]}>
                {tab.count}
              </Text>
            </Pressable>
          );
        })}

        {(isGamepadActive || isTv) && (
          <View
            style={[
              styles.shoulderBadge,
              {backgroundColor: withAlpha(textPrimary, 0.12)},
            ]}>
            <Text style={[styles.shoulderBadgeText, {color: textPrimary}]}>
              RB
            </Text>
          </View>
        )}
      </View>

      {/* States */}
      {loading && mappedItems.length === 0 ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={primaryColor} />
          <Text style={[styles.stateText, {color: textMuted}]}>
            {t('Loading...', {defaultValue: 'Loading...'})}
          </Text>
        </View>
      ) : error && mappedItems.length === 0 ? (
        <View style={styles.centerState}>
          <Icon source="alert-circle-outline" size={40} color={textMuted} />
          <Text style={[styles.stateText, {color: textMuted}]}>
            {t('Could not load achievement details', {
              defaultValue: 'Failed to load achievements. Please try again.',
            })}
          </Text>
          <Pressable
            focusable={true}
            accessibilityRole="button"
            onPress={handleRetry}
            style={({pressed}) => [
              styles.retryBtn,
              {backgroundColor: primaryColor},
              pressed && styles.cardPressed,
            ]}>
            <Text style={[styles.retryBtnText, {color: onPrimaryColor}]}>
              {t('Retry', {defaultValue: 'Retry'})}
            </Text>
          </Pressable>
        </View>
      ) : showArchivements.length === 0 ? (
        <View style={styles.centerState}>
          <Icon
            source={searchQuery.trim() ? 'magnify-close' : 'trophy-outline'}
            size={42}
            color={textMuted}
          />
          <Text style={[styles.stateText, {color: textMuted}]}>
            {emptyMessage}
          </Text>
        </View>
      ) : (
        <FlatList
          key={`ach_detail_cols_${numColumns}`}
          ref={flatListRef}
          data={showArchivements}
          numColumns={numColumns}
          keyExtractor={(item, idx) => `${item?.id || idx}`}
          ListHeaderComponent={renderListHeader()}
          columnWrapperStyle={numColumns > 1 ? styles.columnWrap : undefined}
          contentContainerStyle={[
            styles.listContent,
            {
              paddingHorizontal: horizontalPadding,
              paddingBottom:
                insets.bottom + (isGamepadActive || isTv ? 72 : 24),
            },
          ]}
          showsVerticalScrollIndicator={false}
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          updateCellsBatchingPeriod={40}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          onScrollToIndexFailed={({index}) => {
            flatListRef.current?.scrollToOffset({
              offset: Math.max(0, index * 96),
              animated: true,
            });
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[primaryColor]}
              tintColor={primaryColor}
            />
          }
          renderItem={renderAchievementItem}
        />
      )}

      <GamepadFooterHints
        visible={isGamepadActive || isTv}
        hints={hints}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    paddingBottom: 8,
  },
  headerCompact: {
    paddingTop: 6,
    paddingBottom: 4,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    letterSpacing: -0.2,
    flex: 1,
  },
  headerTitleTv: {
    fontSize: 24,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuAnchor: {
    marginTop: 4,
  },
  menuContent: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchWrap: {
    paddingBottom: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
    paddingBottom: 12,
  },
  filterRowCompact: {
    paddingBottom: 8,
  },
  filterTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  filterTabText: {
    fontSize: 13,
  },
  filterTabCount: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  shoulderBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  shoulderBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  listHeaderWrap: {
    gap: 10,
    marginBottom: 2,
  },
  bannerCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    minHeight: 98,
    backgroundColor: '#141B19',
  },
  bannerCardCompact: {
    minHeight: 76,
  },
  bannerShade: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 5,
    backgroundColor: 'rgba(10, 14, 20, 0.76)',
  },
  bannerShadeCompact: {
    paddingVertical: 9,
    gap: 4,
  },
  bannerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  bannerPercent: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  bannerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerMeta: {
    color: 'rgba(255, 255, 255, 0.84)',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  bannerTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    overflow: 'hidden',
    marginTop: 2,
  },
  bannerFill: {
    height: '100%',
    borderRadius: 2,
  },
  inlineStatusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  inlineStatusText: {
    flex: 1,
    fontSize: 12,
  },
  inlineRetryText: {
    fontSize: 12,
    fontWeight: '600',
  },
  listContent: {
    gap: 10,
  },
  columnWrap: {
    gap: 10,
  },
  gridItemWrap: {
    flex: 1,
    minWidth: 0,
  },
  cardPressed: {
    opacity: 0.85,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
  },
  stateText: {
    fontSize: 14,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  retryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});

export default ArchivementDetail;
