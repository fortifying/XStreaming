import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  InteractionManager,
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
import {debugFactory} from '../utils/debug';
import WebApi from '../web';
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

const log = debugFactory('ArchivementDetail');
const achievementDetailCache = new Map<string, any[]>();

type DetailFilter = 'all' | 'unlocked' | 'lock';
type DetailSort = 'default' | 'score' | 'progress';

const FILTER_ORDER: DetailFilter[] = ['all', 'unlocked', 'lock'];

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
  const bgColor = theme.colors.background;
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

  const titleId = route.params?.titleId;
  const cacheKey = String(titleId || '');
  const gameTitle = route.params?.name || t('Achivements', {defaultValue: 'Achievements'});

  const [loading, setLoading] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [archivements, setArchivements] = React.useState<any[]>(
    () => (cacheKey && achievementDetailCache.get(cacheKey)) || [],
  );
  const [current, setCurrent] = React.useState<DetailFilter>('all');
  const [sortBy, setSortBy] = React.useState<DetailSort>('default');
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [menuVisible, setMenuVisible] = React.useState(false);
  const [menuFocusedIndex, setMenuFocusedIndex] = React.useState(0);
  const [isGamepadActive, setIsGamepadActive] = useGamepadActiveState();
  const [focusedIndex, setFocusedIndex] = React.useState(0);

  const webToken = useSelector((state: any) => state.webToken);
  const flatListRef = React.useRef<FlatList>(null);
  const searchInputRef = React.useRef<TextInput>(null);

  const fetchDetail = React.useCallback(
    async (mode: 'initial' | 'refresh' = 'initial') => {
      if (!titleId) {
        return;
      }
      const hasCached = achievementDetailCache.has(cacheKey);
      if (mode === 'initial') {
        if (!hasCached) {
          setLoading(true);
        }
      } else {
        setRefreshing(true);
      }
      setError(null);
      try {
        log.info('ArchivementDetail titleId:', titleId);
        const webApi = new WebApi(webToken);
        const byId = new Map<string, any>();
        const seen = new Set<string | undefined>();
        let cursor: string | undefined;
        do {
          const page = await webApi.getAchievementDetails(titleId, cursor);
          seen.add(cursor);
          page.items.forEach(item => {
            byId.set(item.id, {
              id: item.id,
              name: item.hidden
                ? t('Secret achievement', {defaultValue: 'Secret achievement'})
                : item.name ??
                  t('Unnamed achievement', {
                    defaultValue: 'Unnamed achievement',
                  }),
              description: item.hidden
                ? t('Unlock this achievement to reveal its details', {
                    defaultValue: 'Unlock this achievement to reveal its details',
                  })
                : item.description ?? '',
              isSecret: item.hidden,
              progressState: item.unlocked ? 'Achieved' : 'NotStarted',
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
            });
          });
          cursor = page.next && !seen.has(page.next) ? page.next : undefined;
        } while (cursor);
        const list = Array.from(byId.values());
        achievementDetailCache.set(cacheKey, list);
        setArchivements(list);
      } catch {
        setError(
          t('Failed to load achievements. Please try again.', {
            defaultValue: 'Failed to load achievements. Please try again.',
          }),
        );
      } finally {
        if (mode === 'initial') {
          setLoading(false);
        } else {
          setRefreshing(false);
        }
      }
    },
    [titleId, cacheKey, webToken, t],
  );

  React.useEffect(() => {
    const cached = cacheKey ? achievementDetailCache.get(cacheKey) : undefined;
    if (cached) {
      setArchivements(cached);
    }
    const task = InteractionManager.runAfterInteractions(() => {
      fetchDetail('initial');
    });
    return () => task.cancel();
  }, [titleId, cacheKey, webToken]);

  React.useEffect(() => {
    if (searchOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
    }
  }, [searchOpen]);

  const counts = React.useMemo(() => {
    let unlocked = 0;
    for (const item of archivements) {
      if (item.progressState === 'Achieved') {
        unlocked += 1;
      }
    }
    return {
      all: archivements.length,
      unlocked,
      lock: archivements.length - unlocked,
    };
  }, [archivements]);

  const showArchivements = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = archivements.filter(item => {
      const achieved = item.progressState === 'Achieved';
      if (current === 'unlocked' && !achieved) {
        return false;
      }
      if (current === 'lock' && achieved) {
        return false;
      }
      if (query) {
        const name = String(item.name || '').toLowerCase();
        const desc = String(item.description || '').toLowerCase();
        return name.includes(query) || desc.includes(query);
      }
      return true;
    });

    if (sortBy === 'default') {
      return filtered;
    }
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'score') {
        return getAchievementScore(b) - getAchievementScore(a);
      }
      return getAchievementProgress(b) - getAchievementProgress(a);
    });
    return sorted;
  }, [archivements, current, searchQuery, sortBy]);

  React.useEffect(() => {
    setFocusedIndex(0);
  }, [current, searchQuery, sortBy]);

  React.useEffect(() => {
    if (showArchivements.length === 0) {
      return;
    }
    setFocusedIndex(prev => Math.min(prev, showArchivements.length - 1));
  }, [showArchivements.length]);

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

  const menuItemCount = 4;
  const executeMenuAction = React.useCallback(
    (index: number) => {
      setMenuVisible(false);
      if (index === 0) {
        fetchDetail('refresh');
      } else if (index === 1) {
        setSortBy('default');
      } else if (index === 2) {
        setSortBy('score');
      } else if (index === 3) {
        setSortBy('progress');
      }
    },
    [fetchDetail],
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
    {key: 'all', label: t('All', {defaultValue: 'All'}), count: counts.all},
    {
      key: 'unlocked',
      label: t('Unlocked', {defaultValue: 'Unlocked'}),
      count: counts.unlocked,
    },
    {key: 'lock', label: t('Lock', {defaultValue: 'Locked'}), count: counts.lock},
  ];

  const emptyMessage = searchQuery.trim()
    ? t('No matching achievements found.', {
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
              leadingIcon={sortBy === 'default' ? 'check' : 'format-list-bulleted'}
              title={t('Sort: Default', {defaultValue: 'Sort: Default'})}
              titleStyle={{
                color: sortBy === 'default' ? primaryColor : textPrimary,
              }}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 1
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(1)}
            />
            <Menu.Item
              leadingIcon={sortBy === 'score' ? 'check' : 'alpha-g-circle-outline'}
              title={t('Sort: Gamerscore', {defaultValue: 'Sort: Gamerscore'})}
              titleStyle={{
                color: sortBy === 'score' ? primaryColor : textPrimary,
              }}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 2
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(2)}
            />
            <Menu.Item
              leadingIcon={sortBy === 'progress' ? 'check' : 'percent-outline'}
              title={t('Sort: Progress', {defaultValue: 'Sort: Progress'})}
              titleStyle={{
                color: sortBy === 'progress' ? primaryColor : textPrimary,
              }}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 3
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(3)}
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
      {loading && archivements.length === 0 ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={primaryColor} />
          <Text style={[styles.stateText, {color: textMuted}]}>
            {t('Loading...', {defaultValue: 'Loading...'})}
          </Text>
        </View>
      ) : error && archivements.length === 0 ? (
        <View style={styles.centerState}>
          <Icon source="alert-circle-outline" size={40} color={textMuted} />
          <Text style={[styles.stateText, {color: textMuted}]}>{error}</Text>
          <Pressable
            focusable={true}
            accessibilityRole="button"
            onPress={() => fetchDetail('initial')}
            style={({pressed}) => [
              styles.retryBtn,
              {backgroundColor: primaryColor},
              pressed && styles.cardPressed,
            ]}>
            <Text
              style={[
                styles.retryBtnText,
                {color: theme.colors.onPrimary || '#FFFFFF'},
              ]}>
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
          maxToRenderPerBatch={8}
          windowSize={5}
          onScrollToIndexFailed={({index}) => {
            flatListRef.current?.scrollToOffset({
              offset: Math.max(0, index * 96),
              animated: true,
            });
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchDetail('refresh')}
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
