import React from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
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
import {
  achievementGameProgress,
  achievementNumber,
  detailArtwork,
  gameArtwork,
  gamerscoreCompletion,
  type AchievementArtwork,
  type AchievementGame,
} from '../web/achievements';
import useAchievementPages from '../utils/useAchievementPages';
import AchievementImage from '../components/AchievementImage';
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
let cachedAchievementHistory: AchievementGame[] | null = null;
let cachedTotalGamerscore: number | undefined;
let cachedArtworkMap: Map<string, AchievementArtwork> | undefined;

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

type AchievementFilter = 'all' | 'started' | 'complete' | 'not-started';
type AchievementSort = 'xbox' | 'recent' | 'score' | 'completion' | 'name';

const FILTER_ORDER: AchievementFilter[] = [
  'all',
  'started',
  'complete',
  'not-started',
];

const gameKey = (game: AchievementGame) => game.titleId;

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

function formatUnlockTime(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) {
    return '';
  }
  const d = new Date(ts);
  const pad = (n: number) => (n < 10 ? '0' + n : String(n));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function compareSpotlight(a: AchievementGame, b: AchievementGame) {
  const started = (game: AchievementGame) =>
    Number(achievementGameProgress(game) === 'started');
  return (
    started(b) - started(a) ||
    (b.lastUnlock ?? 0) - (a.lastUnlock ?? 0) ||
    (gamerscoreCompletion(b) ?? -1) - (gamerscoreCompletion(a) ?? -1)
  );
}

function resolveCardImageUris(
  game: AchievementGame,
  art: AchievementArtwork | undefined,
  fallbackGames: Record<string, any> | null,
  xcloudLookup: {byTitleId: Map<string, string>; byName: Map<string, string>},
  wide = false,
): string[] {
  const urls = [...gameArtwork(game, art, wide)];
  const mockUrls = fallbackGames?.[game.titleId]?.image_urls;
  if (mockUrls) {
    const mockCandidates = wide
      ? [mockUrls.hero, mockUrls.box_art, mockUrls.poster]
      : [mockUrls.box_art, mockUrls.poster];
    for (const raw of mockCandidates) {
      const normalized = normalizeImageUrl(raw);
      if (normalized && !urls.includes(normalized)) {
        urls.push(normalized);
      }
    }
  }
  const idKey = String(game.titleId || '')
    .trim()
    .toLowerCase();
  const nameKey = normalizeTitleKey(game.name);
  const xcloudUrl =
    (idKey && xcloudLookup.byTitleId.get(idKey)) ||
    (nameKey && xcloudLookup.byName.get(nameKey)) ||
    '';
  if (xcloudUrl && !urls.includes(xcloudUrl)) {
    urls.push(xcloudUrl);
  }
  return urls;
}

interface AchievementCardProps {
  item: AchievementGame;
  imageUris: string[];
  revision: number;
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
    imageUris,
    revision,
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
    const ratio = gamerscoreCompletion(item) ?? 0;
    const percent = Math.floor(ratio * 100);
    const isCompleted = achievementGameProgress(item) === 'complete';
    const unlockText = formatUnlockTime(item.lastUnlock);
    const thumbSize = isTv ? 62 : 54;
    const currentGs = item.currentGamerscore ?? 0;
    const maxGs = item.maxGamerscore ?? 0;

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
              borderColor,
            },
          ]}>
          <AchievementImage
            uris={imageUris}
            icon="trophy-outline"
            revision={revision}
          />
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
            <View style={styles.metaLeft}>
              <Text
                numberOfLines={1}
                style={[styles.metaText, {color: textMuted}]}>
                {currentGs.toLocaleString()} / {maxGs.toLocaleString()} G
              </Text>
              {item.earnedAchievements !== undefined && (
                <View style={styles.unlockChip}>
                  <Icon source="trophy-outline" size={12} color={textMuted} />
                  <Text style={[styles.metaText, {color: textMuted}]}>
                    {item.earnedAchievements.toLocaleString()}
                  </Text>
                </View>
              )}
            </View>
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

  const webToken = useSelector((state: any) => state.webToken);
  const webApi = React.useMemo(() => new WebApi(webToken), [webToken]);

  const fetchPage = React.useCallback(
    (cursor: string | undefined, signal: AbortSignal) =>
      webApi.getAchievementGames(cursor, signal),
    [webApi],
  );
  const {items, loading, refreshing, error, hasMore, load} =
    useAchievementPages(fetchPage, gameKey);

  React.useEffect(() => {
    if (items.length > 0) {
      cachedAchievementHistory = items;
    }
  }, [items]);

  const activeItems =
    items.length > 0 ? items : cachedAchievementHistory || [];

  const [artwork, setArtwork] = React.useState<
    Map<string, AchievementArtwork> | undefined
  >(() => cachedArtworkMap);
  const [gamerscore, setGamerscore] = React.useState<number | undefined>(
    () => cachedTotalGamerscore,
  );
  const [refreshCount, setRefreshCount] = React.useState(0);
  const [filter, setFilter] = React.useState<AchievementFilter>('all');
  const [sortBy, setSortBy] = React.useState<AchievementSort>('xbox');
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [menuVisible, setMenuVisible] = React.useState(false);
  const [menuFocusedIndex, setMenuFocusedIndex] = React.useState(0);
  const [isGamepadActive, setIsGamepadActive] = useGamepadActiveState();
  const [focusedIndex, setFocusedIndex] = React.useState(0);

  const listRef = React.useRef<FlatList<AchievementGame>>(null);
  const searchInputRef = React.useRef<TextInput>(null);
  const fallbackGames = React.useMemo(() => getGames(), []);
  const xcloudLookup = React.useMemo(() => buildXcloudImageLookup(), []);

  React.useLayoutEffect(() => {
    (navigation as any).setOptions?.({headerShown: false});
  }, [navigation]);

  React.useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    webApi
      .getAchievementArtwork(signal)
      .then(value => {
        if (!signal.aborted) {
          cachedArtworkMap = value;
          setArtwork(value);
        }
      })
      .catch(() => {});
    webApi
      .getUserProfile(signal)
      .then(profile => {
        if (!signal.aborted) {
          const parsed = achievementNumber(profile.Gamerscore);
          if (parsed !== undefined) {
            cachedTotalGamerscore = parsed;
            setGamerscore(parsed);
          }
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [webApi, refreshCount]);

  React.useEffect(() => {
    if (searchOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
    }
  }, [searchOpen]);

  const {
    visibleItems,
    spotlight,
    counts,
    completeCount,
    unlockedCount,
    missingUnlocks,
  } = React.useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    const visible: AchievementGame[] = [];
    let featured: AchievementGame | undefined;
    let started = 0;
    let complete = 0;
    let notStarted = 0;
    let unlocked = 0;
    let missing = false;

    for (const game of activeItems) {
      const progress = achievementGameProgress(game);
      if (progress === 'complete') {
        complete += 1;
      } else if (progress === 'started') {
        started += 1;
      } else if (progress === 'not-started') {
        notStarted += 1;
      }
      if (game.earnedAchievements === undefined) {
        missing = true;
      } else {
        unlocked += game.earnedAchievements;
      }

      if (!featured || compareSpotlight(game, featured) < 0) {
        featured = game;
      }

      if (filter !== 'all' && progress !== filter) {
        continue;
      }
      if (query && !game.name.toLocaleLowerCase().includes(query)) {
        continue;
      }
      visible.push(game);
    }

    if (sortBy !== 'xbox') {
      visible.sort((a, b) => {
        const nameCmp = a.name.localeCompare(b.name);
        switch (sortBy) {
          case 'recent':
            return (b.lastUnlock ?? 0) - (a.lastUnlock ?? 0) || nameCmp;
          case 'score':
            return (
              (b.currentGamerscore ?? -1) - (a.currentGamerscore ?? -1) ||
              nameCmp
            );
          case 'completion':
            return (
              (gamerscoreCompletion(b) ?? -1) -
                (gamerscoreCompletion(a) ?? -1) || nameCmp
            );
          default:
            return nameCmp;
        }
      });
    }

    return {
      visibleItems: visible,
      spotlight: featured,
      counts: {
        all: activeItems.length,
        started,
        complete,
        'not-started': notStarted,
      },
      completeCount: complete,
      unlockedCount: unlocked,
      missingUnlocks: missing,
    };
  }, [activeItems, filter, searchQuery, sortBy]);

  const showSpotlight = Boolean(
    spotlight && filter === 'all' && !searchQuery.trim(),
  );

  React.useEffect(() => {
    setFocusedIndex(0);
  }, [filter, searchQuery, sortBy]);

  React.useEffect(() => {
    if (visibleItems.length === 0) {
      return;
    }
    setFocusedIndex(prev => {
      const minIdx = showSpotlight ? -1 : 0;
      return Math.max(minIdx, Math.min(prev, visibleItems.length - 1));
    });
  }, [visibleItems.length, showSpotlight]);

  const handleRefresh = React.useCallback(() => {
    load(false, true);
    setRefreshCount(count => count + 1);
  }, [load]);

  const handleRetry = React.useCallback(() => {
    load(hasMore);
  }, [load, hasMore]);

  const openGame = React.useCallback(
    (game: AchievementGame) => {
      const artUrls = detailArtwork(artwork?.get(game.titleId));
      navigation.navigate('AchivementDetail', {
        name: game.name,
        titleId: game.titleId,
        artwork: artUrls.length > 0 ? artUrls : undefined,
        currentGamerscore: game.currentGamerscore,
        maxGamerscore: game.maxGamerscore,
      });
    },
    [artwork, navigation],
  );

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
        setSortBy('score');
      } else if (index === 4) {
        setSortBy('completion');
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
      setFocusedIndex(prev => {
        if (prev < 0) {
          return -1;
        }
        if (prev < numColumns && showSpotlight) {
          listRef.current?.scrollToOffset({offset: 0, animated: true});
          return -1;
        }
        return Math.max(0, prev - numColumns);
      });
    },
    onDown: () => {
      if (menuVisible) {
        setMenuFocusedIndex(prev => (prev + 1) % menuItemCount);
        return;
      }
      setFocusedIndex(prev => {
        if (prev < 0) {
          return 0;
        }
        return Math.min(Math.max(0, visibleItems.length - 1), prev + numColumns);
      });
    },
    onLeft: () => {
      if (menuVisible || focusedIndex < 0) {
        return;
      }
      if (numColumns > 1) {
        setFocusedIndex(prev => Math.max(0, prev - 1));
      }
    },
    onRight: () => {
      if (menuVisible || focusedIndex < 0) {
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
      if (focusedIndex === -1 && spotlight) {
        openGame(spotlight);
        return;
      }
      const target = visibleItems[focusedIndex];
      if (target) {
        openGame(target);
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
      key: 'started',
      label: t('In progress', {defaultValue: 'In progress'}),
      count: counts.started,
    },
    {
      key: 'complete',
      label: t('Completed', {defaultValue: 'Completed'}),
      count: counts.complete,
    },
    {
      key: 'not-started',
      label: t('No unlocks', {defaultValue: 'No unlocks'}),
      count: counts['not-started'],
    },
  ];

  const emptyMessage = searchQuery.trim()
    ? t('No matching achievement games', {
        defaultValue: 'No matching games found.',
      })
    : filter === 'complete'
    ? t('No completed games yet.', {defaultValue: 'No completed games yet.'})
    : filter === 'started'
    ? t('No games in progress.', {defaultValue: 'No games in progress.'})
    : filter === 'not-started'
    ? t('No matching achievement games', {
        defaultValue: 'No unstarted games found.',
      })
    : t('No achievement game history', {
        defaultValue: 'No achievements found.',
      });

  const imageUrisById = React.useMemo(() => {
    const map = new Map<string, string[]>();
    for (const game of visibleItems) {
      map.set(
        game.titleId,
        resolveCardImageUris(
          game,
          artwork?.get(game.titleId),
          fallbackGames,
          xcloudLookup,
          false,
        ),
      );
    }
    return map;
  }, [visibleItems, artwork, fallbackGames, xcloudLookup]);

  const handlePressCard = React.useCallback(
    (index: number, item: AchievementGame) => {
      setFocusedIndex(index);
      openGame(item);
    },
    [openGame],
  );

  const renderGameCard = React.useCallback(
    ({item, index}: {item: AchievementGame; index: number}) => {
      const isFocused = (isGamepadActive || isTv) && focusedIndex === index;
      const imageUris = imageUrisById.get(item.titleId) || [];
      return (
        <View style={numColumns > 1 ? styles.gridItemWrap : undefined}>
          <AchievementCard
            item={item}
            imageUris={imageUris}
            revision={refreshCount}
            isFocused={isFocused}
            isTv={isTv}
            surfaceColor={surfaceColor}
            textPrimary={textPrimary}
            textMuted={textMuted}
            borderColor={borderColor}
            primaryColor={primaryColor}
            trackColor={trackColor}
            onPress={() => handlePressCard(index, item)}
          />
        </View>
      );
    },
    [
      isGamepadActive,
      isTv,
      focusedIndex,
      imageUrisById,
      numColumns,
      refreshCount,
      surfaceColor,
      textPrimary,
      textMuted,
      borderColor,
      primaryColor,
      trackColor,
      handlePressCard,
    ],
  );

  const spotlightUris = React.useMemo(
    () =>
      spotlight
        ? resolveCardImageUris(
            spotlight,
            artwork?.get(spotlight.titleId),
            fallbackGames,
            xcloudLookup,
            true,
          )
        : [],
    [spotlight, artwork, fallbackGames, xcloudLookup],
  );

  const renderListHeader = () => {
    if (activeItems.length === 0 || searchQuery.trim().length > 0) {
      return null;
    }
    const spotlightRatio = spotlight ? gamerscoreCompletion(spotlight) ?? 0 : 0;
    const spotlightPercent = Math.floor(spotlightRatio * 100);
    const spotlightFocused = (isGamepadActive || isTv) && focusedIndex === -1;

    return (
      <View style={styles.listHeaderWrap}>
        {/* Compact Gamerscore & Progress Summary Strip */}
        <View
          style={[
            styles.summaryStrip,
            {backgroundColor: surfaceColor, borderColor},
          ]}>
          <View style={styles.summaryCell}>
            <Icon source="medal-outline" size={16} color={primaryColor} />
            <View style={styles.summaryCellText}>
              <Text
                numberOfLines={1}
                style={[styles.summaryValue, {color: textPrimary}]}>
                {gamerscore !== undefined ? gamerscore.toLocaleString() : '—'}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.summaryLabel, {color: textMuted}]}>
                {isLandscape
                  ? t('Total Gamerscore', {defaultValue: 'Total Gamerscore'})
                  : t('Gamerscore', {defaultValue: 'Gamerscore'})}
              </Text>
            </View>
          </View>

          <View
            style={[styles.summaryDivider, {backgroundColor: borderColor}]}
          />

          <View style={styles.summaryCell}>
            <Icon source="trophy-outline" size={16} color={primaryColor} />
            <View style={styles.summaryCellText}>
              <Text
                numberOfLines={1}
                style={[styles.summaryValue, {color: textPrimary}]}>
                {unlockedCount.toLocaleString()}
                {hasMore || missingUnlocks ? '+' : ''}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.summaryLabel, {color: textMuted}]}>
                {isLandscape
                  ? t('Achievements unlocked', {
                      defaultValue: 'Achievements unlocked',
                    })
                  : t('Unlocked', {defaultValue: 'Unlocked'})}
              </Text>
            </View>
          </View>

          <View
            style={[styles.summaryDivider, {backgroundColor: borderColor}]}
          />

          <View style={styles.summaryCell}>
            <Icon
              source="check-decagram-outline"
              size={16}
              color={primaryColor}
            />
            <View style={styles.summaryCellText}>
              <Text
                numberOfLines={1}
                style={[styles.summaryValue, {color: textPrimary}]}>
                {completeCount.toLocaleString()}
                {hasMore ? '+' : ''}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.summaryLabel, {color: textMuted}]}>
                {isLandscape
                  ? t('Full Gamerscore', {defaultValue: 'Full Gamerscore'})
                  : t('Completed', {defaultValue: 'Completed'})}
              </Text>
            </View>
          </View>
        </View>

        {/* Compact Spotlight Card */}
        {showSpotlight && spotlight && (
          <Pressable
            focusable={true}
            accessibilityRole="button"
            accessibilityLabel={`${spotlight.name}, ${spotlightPercent}%`}
            onPress={() => {
              setFocusedIndex(-1);
              openGame(spotlight);
            }}
            style={({pressed}) => [
              styles.spotlightCard,
              isLandscape && styles.spotlightCardCompact,
              {
                borderColor: spotlightFocused ? primaryColor : borderColor,
                borderWidth: spotlightFocused ? 2 : StyleSheet.hairlineWidth,
              },
              pressed && styles.cardPressed,
            ]}>
            <AchievementImage
              uris={spotlightUris}
              icon="trophy-outline"
              revision={refreshCount}
            />
            <View
              style={[
                styles.spotlightShade,
                isLandscape && styles.spotlightShadeCompact,
              ]}>
              <View style={styles.spotlightInfo}>
                <Text numberOfLines={1} style={styles.spotlightEyebrow}>
                  {t(
                    achievementGameProgress(spotlight) === 'started'
                      ? 'Continue your achievement hunt'
                      : 'Explore your achievement history',
                    {defaultValue: 'Continue your achievement hunt'},
                  )}
                </Text>
                <Text numberOfLines={1} style={styles.spotlightTitle}>
                  {spotlight.name}
                </Text>
                <View style={styles.spotlightMetaRow}>
                  <Text numberOfLines={1} style={styles.spotlightMeta}>
                    {(spotlight.currentGamerscore ?? 0).toLocaleString()} /{' '}
                    {(spotlight.maxGamerscore ?? 0).toLocaleString()} G ·{' '}
                    {spotlightPercent}%
                  </Text>
                  <View style={styles.spotlightTrack}>
                    <View
                      style={[
                        styles.spotlightFill,
                        {
                          width: `${spotlightPercent}%`,
                          backgroundColor: primaryColor,
                        },
                      ]}
                    />
                  </View>
                </View>
              </View>

              <View
                style={[
                  styles.spotlightCta,
                  {backgroundColor: primaryColor},
                ]}>
                <Text
                  numberOfLines={1}
                  style={[styles.spotlightCtaText, {color: onPrimaryColor}]}>
                  {isLandscape
                    ? t('View achievements', {defaultValue: 'View achievements'})
                    : t('View', {defaultValue: 'View'})}
                </Text>
                <Icon source="chevron-right" size={16} color={onPrimaryColor} />
              </View>
            </View>
          </Pressable>
        )}

        {/* Non-blocking status banner while more pages load or partial error */}
        {loading && hasMore && (
          <View
            style={[
              styles.inlineStatusBar,
              {backgroundColor: surfaceColor, borderColor},
            ]}>
            <ActivityIndicator size="small" color={primaryColor} />
            <Text style={[styles.inlineStatusText, {color: textMuted}]}>
              {t('Loading...', {defaultValue: 'Loading...'})}
            </Text>
          </View>
        )}
        {error && activeItems.length > 0 && (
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
                sortBy === 'score' ? 'check' : 'alpha-g-circle-outline'
              }
              title={`${t('Sort', {defaultValue: 'Sort'})}: ${t(
                'Gamerscore earned',
                {defaultValue: 'Gamerscore'},
              )}`}
              titleStyle={{
                color: sortBy === 'score' ? primaryColor : textPrimary,
              }}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 3
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(3)}
            />
            <Menu.Item
              leadingIcon={
                sortBy === 'completion' ? 'check' : 'percent-outline'
              }
              title={`${t('Sort', {defaultValue: 'Sort'})}: ${t(
                'Gamerscore progress',
                {defaultValue: 'Progress'},
              )}`}
              titleStyle={{
                color: sortBy === 'completion' ? primaryColor : textPrimary,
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
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={[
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
      </ScrollView>

      {/* States */}
      {loading && activeItems.length === 0 ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={primaryColor} />
          <Text style={[styles.stateText, {color: textMuted}]}>
            {t('Loading...', {defaultValue: 'Loading...'})}
          </Text>
        </View>
      ) : error && activeItems.length === 0 ? (
        <View style={styles.centerState}>
          <Icon source="alert-circle-outline" size={40} color={textMuted} />
          <Text style={[styles.stateText, {color: textMuted}]}>
            {t('Could not load achievement games', {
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
      ) : visibleItems.length === 0 ? (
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
          key={`ach_cols_${numColumns}`}
          ref={listRef}
          data={visibleItems}
          numColumns={numColumns}
          keyExtractor={gameKey}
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
            listRef.current?.scrollToOffset({
              offset: Math.max(0, index * 86),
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
          renderItem={renderGameCard}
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
    paddingBottom: 8,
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
  filterScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
    paddingBottom: 10,
    minHeight: 46,
  },
  filterRowCompact: {
    paddingBottom: 8,
    minHeight: 44,
  },
  filterTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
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
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  summaryCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minWidth: 0,
    paddingHorizontal: 4,
  },
  summaryCellText: {
    minWidth: 0,
    flexShrink: 1,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    lineHeight: 18,
  },
  summaryLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  summaryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
  },
  spotlightCard: {
    borderRadius: 14,
    overflow: 'hidden',
    minHeight: 92,
    backgroundColor: '#141B19',
  },
  spotlightCardCompact: {
    minHeight: 78,
  },
  spotlightShade: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: 'rgba(10, 14, 20, 0.76)',
  },
  spotlightShadeCompact: {
    paddingVertical: 9,
  },
  spotlightInfo: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  spotlightEyebrow: {
    color: 'rgba(255, 255, 255, 0.76)',
    fontSize: 11,
    fontWeight: '500',
  },
  spotlightTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  spotlightMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  spotlightMeta: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  spotlightTrack: {
    flex: 1,
    maxWidth: 110,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    overflow: 'hidden',
  },
  spotlightFill: {
    height: '100%',
    borderRadius: 2,
  },
  spotlightCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 7,
    borderRadius: 999,
    flexShrink: 0,
  },
  spotlightCtaText: {
    fontSize: 12,
    fontWeight: '600',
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
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  unlockChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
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
