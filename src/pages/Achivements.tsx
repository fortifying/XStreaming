import React from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Image,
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
import WebApi from '../web';
import {gameArtwork} from '../web/achievements';
import {NavigationProp} from '../types/navigation';
import {
  useGamepadActiveState,
  useGamepadNavigation,
} from '../utils/useGamepadNavigation';
import {getXcloudData} from '../store/xcloudStore';
import GamepadFooterHints, {
  GamepadHintItem,
} from '../components/GamepadFooterHints';

let cachedGames: Record<string, any> | null = null;
let cachedAchievementHistory: Achievement[] | null = null;
const getGames = () => {
  if (!cachedGames) {
    try {
      cachedGames = require('../mock/games.json');
    } catch {
      cachedGames = {};
    }
  }
  return cachedGames;
};

type Achievement = {
  name: string;
  titleId: string;
  image?: string;
  lastUnlock: string;
  currentGamerscore: number;
  maxGamerscore: number;
};

type AchievementFilter = 'all' | 'in_progress' | 'completed';
type AchievementSort = 'recent' | 'progress' | 'name';

const FILTER_ORDER: AchievementFilter[] = ['all', 'in_progress', 'completed'];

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

function getProgressRatio(item: Achievement): number {
  const max = Number(item?.maxGamerscore || 0);
  const cur = Number(item?.currentGamerscore || 0);
  if (max <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, cur / max));
}

function normalizeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') {
    return '';
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`;
  }
  return `https://${trimmed}`;
}

function normalizeTitleKey(value: unknown): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[®™©]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function buildXcloudImageLookup() {
  const byTitleId = new Map<string, string>();
  const byName = new Map<string, string>();
  try {
    const cacheData = getXcloudData();
    const titles: any[] = Array.isArray(cacheData?.titles)
      ? cacheData.titles
      : [];
    for (const entry of titles) {
      if (!entry) {
        continue;
      }
      const img = normalizeImageUrl(
        entry.Image_BoxArt?.URL ||
          entry.Image_Poster?.URL ||
          entry.details?.posterUrl ||
          entry.Image_Tile?.URL ||
          entry.box_art ||
          entry.poster,
      );
      if (!img) {
        continue;
      }
      const idCandidates = [
        entry.titleId,
        entry.XCloudTitleId,
        entry.xboxTitleId,
        entry.XboxTitleId,
      ];
      for (const id of idCandidates) {
        if (id != null && String(id).trim()) {
          byTitleId.set(String(id).trim().toLowerCase(), img);
        }
      }
      const nameCandidates = [
        entry.title,
        entry.ProductTitle,
        entry.localizedTitle,
      ];
      for (const name of nameCandidates) {
        const key = normalizeTitleKey(name);
        if (key && !byName.has(key)) {
          byName.set(key, img);
        }
      }
    }
  } catch {
    // Ignore cache read failures
  }
  return {byTitleId, byName};
}

function formatUnlockTime(isoString: string): string {
  if (!isoString) {
    return '';
  }
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) {
    return '';
  }
  const d = new Date(ts);
  const pad = (n: number) => (n < 10 ? '0' + n : String(n));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

interface AchievementCardProps {
  item: Achievement;
  isFocused: boolean;
  isTv: boolean;
  surfaceColor: string;
  textPrimary: string;
  textMuted: string;
  borderColor: string;
  primaryColor: string;
  trackColor: string;
  onPress: () => void;
}

const AchievementCard: React.FC<AchievementCardProps> = React.memo(
  ({
    item,
    isFocused,
    isTv,
    surfaceColor,
    textPrimary,
    textMuted,
    borderColor,
    primaryColor,
    trackColor,
    onPress,
  }) => {
    const [imageFailed, setImageFailed] = React.useState(false);
    const ratio = getProgressRatio(item);
    const percent = Math.floor(ratio * 100);
    const isCompleted = percent >= 100 && item.maxGamerscore > 0;
    const unlockText = formatUnlockTime(item.lastUnlock);
    const thumbSize = isTv ? 62 : 54;

    return (
      <Pressable
        focusable={true}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${percent}%`}
        onPress={onPress}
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
        {isCompleted && (
          <View
            style={[styles.completedRail, {backgroundColor: primaryColor}]}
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
          {item.image && !imageFailed ? (
            <Image
              source={{uri: item.image, cache: 'force-cache'}}
              resizeMode="cover"
              onError={() => setImageFailed(true)}
              style={{
                width: thumbSize,
                height: thumbSize,
                borderRadius: 10,
              }}
            />
          ) : (
            <Icon
              source="trophy-outline"
              size={24}
              color={isCompleted ? primaryColor : textMuted}
            />
          )}
        </View>

        <View style={styles.contentCol}>
          <View style={styles.topRow}>
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[
                styles.gameName,
                {color: textPrimary},
                isTv && styles.gameNameTv,
              ]}>
              {item.name}
            </Text>
            <Text
              style={[
                styles.percentText,
                {color: isCompleted ? primaryColor : textMuted},
              ]}>
              {percent}%
            </Text>
          </View>

          <View style={styles.metaRow}>
            <Text
              numberOfLines={1}
              style={[styles.metaText, {color: textMuted}]}>
              {item.currentGamerscore} / {item.maxGamerscore} G
            </Text>
            {unlockText ? (
              <Text
                numberOfLines={1}
                style={[styles.metaText, {color: textMuted}]}>
                {unlockText}
              </Text>
            ) : null}
          </View>

          <View style={[styles.progressTrack, {backgroundColor: trackColor}]}>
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
        </View>
      </Pressable>
    );
  },
);

function AchivementScreen({navigation}: {navigation: NavigationProp}) {
  const {t} = useTranslation();
  const theme = useTheme();
  const isLight = !theme.dark;
  const insets = useSafeAreaInsets();
  const {width, height} = useWindowDimensions();
  const isTv = Platform.isTV;
  const isLandscape = width > height;
  const numColumns = isTv || width >= 900 ? 2 : 1;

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

  const [loading, setLoading] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [archivements, setArchivements] = React.useState<Achievement[]>(
    () => cachedAchievementHistory || [],
  );
  const [filter, setFilter] = React.useState<AchievementFilter>('all');
  const [sortBy, setSortBy] = React.useState<AchievementSort>('recent');
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [menuVisible, setMenuVisible] = React.useState(false);
  const [menuFocusedIndex, setMenuFocusedIndex] = React.useState(0);
  const [isGamepadActive, setIsGamepadActive] = useGamepadActiveState();
  const [focusedIndex, setFocusedIndex] = React.useState(0);

  const listRef = React.useRef<FlatList>(null);
  const searchInputRef = React.useRef<TextInput>(null);
  const webToken = useSelector((state: any) => state.webToken);

  React.useLayoutEffect(() => {
    (navigation as any).setOptions?.({headerShown: false});
  }, [navigation]);

  const fetchAchievements = React.useCallback(
    async (mode: 'initial' | 'refresh' = 'initial') => {
      if (mode === 'initial') {
        if (!cachedAchievementHistory || cachedAchievementHistory.length === 0) {
          setLoading(true);
        }
        setError(null);
      } else {
        setRefreshing(true);
        setError(null);
      }
      try {
        const webApi = new WebApi(webToken);
        const byTitleId = new Map<string, Achievement>();
        const seen = new Set<string | undefined>();
        let cursor: string | undefined;
        const artworkPromise = webApi.getAchievementArtwork().catch(() => null);
        do {
          const page = await webApi.getAchievementGames(cursor);
          seen.add(cursor);
          page.items.forEach(game => {
            byTitleId.set(game.titleId, {
              titleId: game.titleId,
              name: game.name,
              image: game.displayImage,
              lastUnlock: game.lastUnlock
                ? new Date(game.lastUnlock).toISOString()
                : '',
              currentGamerscore: game.currentGamerscore ?? 0,
              maxGamerscore: game.maxGamerscore ?? 0,
            });
          });
          cursor = page.next && !seen.has(page.next) ? page.next : undefined;
        } while (cursor);
        const artworkMap = await artworkPromise;
        const list: Achievement[] = Array.from(byTitleId.values());
        const fallbackGames = getGames();
        const xcloudLookup = buildXcloudImageLookup();
        list.forEach(item => {
          if (artworkMap) {
            const art = artworkMap.get(item.titleId);
            const urls = gameArtwork(
              {
                titleId: item.titleId,
                name: item.name,
                displayImage: item.image,
              },
              art,
              false,
            );
            if (urls.length > 0) {
              item.image = urls[0];
            }
          }
          if (
            !item.image &&
            fallbackGames &&
            fallbackGames[item.titleId] &&
            fallbackGames[item.titleId].image_urls
          ) {
            item.image =
              fallbackGames[item.titleId].image_urls.box_art ||
              fallbackGames[item.titleId].image_urls.poster;
          }
          if (!item.image) {
            const idKey = String(item.titleId || '')
              .trim()
              .toLowerCase();
            const nameKey = normalizeTitleKey(item.name);
            const fallbackUrl =
              (idKey && xcloudLookup.byTitleId.get(idKey)) ||
              (nameKey && xcloudLookup.byName.get(nameKey)) ||
              '';
            if (fallbackUrl) {
              item.image = fallbackUrl;
            }
          }
        });
        cachedAchievementHistory = list;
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
    [webToken, t],
  );

  React.useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      fetchAchievements('initial');
    });
    return () => task.cancel();
  }, [webToken]);

  React.useEffect(() => {
    if (searchOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
    }
  }, [searchOpen]);

  const counts = React.useMemo(() => {
    let completed = 0;
    for (const item of archivements) {
      if (getProgressRatio(item) >= 1 && item.maxGamerscore > 0) {
        completed += 1;
      }
    }
    return {
      all: archivements.length,
      in_progress: archivements.length - completed,
      completed,
    };
  }, [archivements]);

  const visibleItems = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = archivements.filter(item => {
      const completed =
        getProgressRatio(item) >= 1 && item.maxGamerscore > 0;
      if (filter === 'completed' && !completed) {
        return false;
      }
      if (filter === 'in_progress' && completed) {
        return false;
      }
      if (query) {
        return String(item.name || '').toLowerCase().includes(query);
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'name') {
        return String(a.name || '').localeCompare(String(b.name || ''));
      }
      if (sortBy === 'progress') {
        return getProgressRatio(b) - getProgressRatio(a);
      }
      const aTs = Date.parse(a.lastUnlock || '') || 0;
      const bTs = Date.parse(b.lastUnlock || '') || 0;
      return bTs - aTs;
    });
    return sorted;
  }, [archivements, filter, searchQuery, sortBy]);

  React.useEffect(() => {
    setFocusedIndex(0);
  }, [filter, searchQuery, sortBy]);

  React.useEffect(() => {
    if (visibleItems.length === 0) {
      return;
    }
    setFocusedIndex(prev => Math.min(prev, visibleItems.length - 1));
  }, [visibleItems.length]);

  const cycleFilter = React.useCallback((delta: number) => {
    setFilter(prev => {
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

  const menuItemCount = 4;
  const executeMenuAction = React.useCallback(
    (index: number) => {
      setMenuVisible(false);
      if (index === 0) {
        fetchAchievements('refresh');
      } else if (index === 1) {
        setSortBy('recent');
      } else if (index === 2) {
        setSortBy('progress');
      } else if (index === 3) {
        setSortBy('name');
      }
    },
    [fetchAchievements],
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
        Math.min(Math.max(0, visibleItems.length - 1), prev + numColumns),
      );
    },
    onLeft: () => {
      if (menuVisible) {
        return;
      }
      if (numColumns > 1) {
        setFocusedIndex(prev => Math.max(0, prev - 1));
      }
    },
    onRight: () => {
      if (menuVisible) {
        return;
      }
      if (numColumns > 1) {
        setFocusedIndex(prev =>
          Math.min(Math.max(0, visibleItems.length - 1), prev + 1),
        );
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
        Math.min(Math.max(0, visibleItems.length - 1), prev + 5 * numColumns),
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
        Math.min(Math.max(0, visibleItems.length - 1), prev + 2 * numColumns),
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
        return;
      }
      const target = visibleItems[focusedIndex];
      if (target) {
        navigation.navigate('AchivementDetail', {
          name: target.name,
          titleId: target.titleId,
        });
      }
    },
    onBack: closeOverlayOrGoBack,
  });

  React.useEffect(() => {
    if (
      (isGamepadActive || isTv) &&
      visibleItems.length > 0 &&
      focusedIndex >= 0
    ) {
      const rowIdx = Math.floor(focusedIndex / numColumns);
      try {
        listRef.current?.scrollToIndex({
          index: rowIdx,
          animated: true,
          viewPosition: 0.35,
        });
      } catch {
        // Handled by onScrollToIndexFailed
      }
    }
  }, [focusedIndex, isGamepadActive, isTv, visibleItems.length, numColumns]);

  const hints = React.useMemo<GamepadHintItem[]>(
    () => [
      {button: 'A', label: t('Select', {defaultValue: 'Select'})},
      {button: 'LB', label: t('Filter', {defaultValue: 'Filter'})},
      {button: 'Y', label: t('Search', {defaultValue: 'Search'})},
      {button: 'MENU', label: t('More', {defaultValue: 'More'})},
      {button: 'B', label: t('Back', {defaultValue: 'Back'})},
    ],
    [t],
  );

  const horizontalPadding = isTv ? 28 : isLandscape ? 20 : 16;

  const filterTabs: Array<{
    key: AchievementFilter;
    label: string;
    count: number;
  }> = [
    {key: 'all', label: t('All', {defaultValue: 'All'}), count: counts.all},
    {
      key: 'in_progress',
      label: t('In progress', {defaultValue: 'In progress'}),
      count: counts.in_progress,
    },
    {
      key: 'completed',
      label: t('Completed', {defaultValue: 'Completed'}),
      count: counts.completed,
    },
  ];

  const emptyMessage = searchQuery.trim()
    ? t('No matching games found.', {defaultValue: 'No matching games found.'})
    : filter === 'completed'
    ? t('No completed games yet.', {defaultValue: 'No completed games yet.'})
    : filter === 'in_progress'
    ? t('No games in progress.', {defaultValue: 'No games in progress.'})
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
            style={[
              styles.headerTitle,
              {color: textPrimary},
              isTv && styles.headerTitleTv,
            ]}>
            {t('Achivements', {defaultValue: 'Achievements'})}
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
              leadingIcon={sortBy === 'recent' ? 'check' : 'clock-outline'}
              title={t('Sort: Recent', {defaultValue: 'Sort: Recent'})}
              titleStyle={{
                color: sortBy === 'recent' ? primaryColor : textPrimary,
              }}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 1
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(1)}
            />
            <Menu.Item
              leadingIcon={sortBy === 'progress' ? 'check' : 'percent-outline'}
              title={t('Sort: Progress', {defaultValue: 'Sort: Progress'})}
              titleStyle={{
                color: sortBy === 'progress' ? primaryColor : textPrimary,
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
                sortBy === 'name' ? 'check' : 'sort-alphabetical-variant'
              }
              title={t('Sort: Name', {defaultValue: 'Sort: Name'})}
              titleStyle={{
                color: sortBy === 'name' ? primaryColor : textPrimary,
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
              placeholder={t('Search games', {defaultValue: 'Search games'})}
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
          const isActive = filter === tab.key;
          return (
            <Pressable
              key={tab.key}
              focusable={true}
              accessibilityRole="tab"
              accessibilityState={{selected: isActive}}
              onPress={() => setFilter(tab.key)}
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
            onPress={() => fetchAchievements('initial')}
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
      ) : visibleItems.length === 0 ? (
        <View style={styles.centerState}>
          <Icon
            source={
              searchQuery.trim() ? 'magnify-close' : 'trophy-outline'
            }
            size={42}
            color={textMuted}
          />
          <Text style={[styles.stateText, {color: textMuted}]}>
            {emptyMessage}
          </Text>
        </View>
      ) : (
        <FlatList
          key={`ach_cols_${numColumns}`}
          ref={listRef}
          data={visibleItems}
          numColumns={numColumns}
          keyExtractor={(item, idx) => `${item.titleId || idx}`}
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
          initialNumToRender={10}
          windowSize={7}
          onScrollToIndexFailed={({index}) => {
            listRef.current?.scrollToOffset({
              offset: Math.max(0, index * 86),
              animated: true,
            });
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchAchievements('refresh')}
              colors={[primaryColor]}
              tintColor={primaryColor}
            />
          }
          renderItem={({item, index}) => {
            const isFocused =
              (isGamepadActive || isTv) && focusedIndex === index;
            return (
              <View style={numColumns > 1 ? styles.gridItemWrap : undefined}>
                <AchievementCard
                  item={item}
                  isFocused={isFocused}
                  isTv={isTv}
                  surfaceColor={surfaceColor}
                  textPrimary={textPrimary}
                  textMuted={textMuted}
                  borderColor={borderColor}
                  primaryColor={primaryColor}
                  trackColor={trackColor}
                  onPress={() => {
                    setFocusedIndex(index);
                    navigation.navigate('AchivementDetail', {
                      name: item.name,
                      titleId: item.titleId,
                    });
                  }}
                />
              </View>
            );
          }}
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
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  headerTitleTv: {
    fontSize: 26,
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
    opacity: 0.85,
  },
  completedRail: {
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
  contentCol: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  gameName: {
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  gameNameTv: {
    fontSize: 17,
  },
  percentText: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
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

export default AchivementScreen;
