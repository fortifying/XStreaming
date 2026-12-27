import React from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Image,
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
import {debugFactory} from '../utils/debug';
import {
  useGamepadActiveState,
  useGamepadNavigation,
} from '../utils/useGamepadNavigation';
import GamepadFooterHints, {
  GamepadHintItem,
} from '../components/GamepadFooterHints';

const log = debugFactory('FriendsScreen');

type FriendFilter = 'all' | 'online' | 'offline';
type FriendSort = 'status' | 'name' | 'lastSeen';

const ONLINE_COLOR = '#22C55E';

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

function isFriendOnline(userinfo: any): boolean {
  return String(userinfo?.presenceState || '').toLowerCase() === 'online';
}

function cleanActivityText(raw: string, online: boolean): string {
  const cleaned = raw
    .replace(/^last seen[^:]*:\s*/i, '')
    .trim();
  if (!cleaned) {
    return '';
  }
  const lower = cleaned.toLowerCase();
  if (lower === 'online' || lower === 'offline' || lower.startsWith('last seen')) {
    return '';
  }
  if (!online && lower === 'home') {
    return '';
  }
  return cleaned;
}

function getGameActivity(userinfo: any): string {
  const online = isFriendOnline(userinfo);
  const details = userinfo?.presenceDetails;
  if (Array.isArray(details)) {
    const primaryGame = details.find(d => d?.IsGame && d?.IsPrimary);
    if (primaryGame) {
      const fromTitle = cleanActivityText(
        String(primaryGame.TitleName || ''),
        online,
      );
      if (fromTitle) {
        return fromTitle;
      }
      const fromPresence = cleanActivityText(
        String(primaryGame.PresenceText || ''),
        online,
      );
      if (fromPresence) {
        return fromPresence;
      }
    }
    const anyGame = details.find(
      d => d?.IsGame && (d?.TitleName || d?.PresenceText),
    );
    if (anyGame) {
      const fromTitle = cleanActivityText(
        String(anyGame.TitleName || ''),
        online,
      );
      if (fromTitle) {
        return fromTitle;
      }
      const fromPresence = cleanActivityText(
        String(anyGame.PresenceText || ''),
        online,
      );
      if (fromPresence) {
        return fromPresence;
      }
    }
  }
  return cleanActivityText(String(userinfo?.presenceText || ''), online);
}

function formatRelativeLastSeen(isoString?: string): string {
  if (!isoString) {
    return '';
  }
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) {
    return '';
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) {
    return 'just now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `${diffMin}m ago`;
  }
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) {
    return `${diffHour}h ago`;
  }
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay}d ago`;
}

function getLastSeenLabel(userinfo: any, online: boolean): string {
  if (online) {
    return '';
  }
  const text = String(userinfo?.presenceText || '').trim();
  if (/^last seen/i.test(text)) {
    const colonIdx = text.indexOf(':');
    return (colonIdx > -1 ? text.slice(0, colonIdx) : text).trim();
  }
  const relative = formatRelativeLastSeen(
    userinfo?.lastSeenDateTimeUtc || userinfo?.detail?.lastSeenDateTimeUtc,
  );
  if (relative) {
    return `Last seen ${relative}`;
  }
  return 'Offline';
}

function getLastSeenTimestamp(userinfo: any): number {
  const raw =
    userinfo?.lastSeenDateTimeUtc || userinfo?.detail?.lastSeenDateTimeUtc;
  const ts = raw ? Date.parse(raw) : NaN;
  return Number.isNaN(ts) ? 0 : ts;
}

function getPrimaryGamertag(userinfo: any): string {
  const tag = String(
    userinfo?.modernGamertag || userinfo?.gamertag || userinfo?.displayName || '',
  ).trim();
  if (!tag) {
    return 'Unknown';
  }
  return userinfo?.modernGamertagSuffix
    ? `${tag} #${userinfo.modernGamertagSuffix}`
    : tag;
}

function getSecondaryIdentity(userinfo: any): string {
  const handle = String(
    userinfo?.displayName || userinfo?.gamertag || userinfo?.modernGamertag || '',
  ).trim();
  const realName = String(userinfo?.realName || '').trim();
  if (handle && realName) {
    return `${handle} (${realName})`;
  }
  return handle || realName;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

interface FriendCardProps {
  userinfo: any;
  isFocused: boolean;
  isTv: boolean;
  surfaceColor: string;
  textPrimary: string;
  textMuted: string;
  borderColor: string;
  primaryColor: string;
  offlineDotColor: string;
  onPress: () => void;
}

const FriendCard: React.FC<FriendCardProps> = React.memo(
  ({
    userinfo,
    isFocused,
    isTv,
    surfaceColor,
    textPrimary,
    textMuted,
    borderColor,
    primaryColor,
    offlineDotColor,
    onPress,
  }) => {
    const [avatarFailed, setAvatarFailed] = React.useState(false);
    const online = isFriendOnline(userinfo);
    const gamertag = getPrimaryGamertag(userinfo);
    const secondary = getSecondaryIdentity(userinfo);
    const gameActivity = getGameActivity(userinfo);
    const lastSeen = getLastSeenLabel(userinfo, online);
    const avatarSize = isTv ? 54 : 46;
    const dotSize = isTv ? 14 : 12;

    return (
      <Pressable
        focusable={true}
        accessibilityRole="button"
        accessibilityLabel={`${gamertag}, ${online ? 'Online' : lastSeen}`}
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
        {online && (
          <View
            style={[styles.onlineRail, {backgroundColor: ONLINE_COLOR}]}
            pointerEvents="none"
          />
        )}

        <View
          style={[
            styles.avatarWrap,
            {width: avatarSize, height: avatarSize},
          ]}>
          {userinfo?.displayPicRaw && !avatarFailed ? (
            <Image
              source={{uri: userinfo.displayPicRaw, cache: 'force-cache'}}
              resizeMode="cover"
              onError={() => setAvatarFailed(true)}
              style={[
                styles.avatarImage,
                {
                  width: avatarSize,
                  height: avatarSize,
                  borderRadius: avatarSize / 2,
                  backgroundColor: withAlpha(textMuted, 0.16),
                },
              ]}
            />
          ) : (
            <View
              style={[
                styles.avatarFallback,
                {
                  width: avatarSize,
                  height: avatarSize,
                  borderRadius: avatarSize / 2,
                  backgroundColor: withAlpha(primaryColor, 0.18),
                },
              ]}>
              <Text
                style={[styles.avatarFallbackText, {color: primaryColor}]}>
                {getInitials(gamertag)}
              </Text>
            </View>
          )}

          <View
            style={[
              styles.statusDot,
              {
                width: dotSize,
                height: dotSize,
                borderRadius: dotSize / 2,
                backgroundColor: online ? ONLINE_COLOR : offlineDotColor,
                borderColor: surfaceColor,
              },
            ]}
          />
        </View>

        <View style={styles.identityCol}>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[
              styles.gamertag,
              {color: textPrimary},
              isTv && styles.gamertagTv,
            ]}>
            {gamertag}
          </Text>
          {secondary ? (
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[styles.secondaryText, {color: textMuted}]}>
              {secondary}
            </Text>
          ) : null}
        </View>

        <View style={styles.statusCol}>
          {gameActivity ? (
            <View style={styles.activityRow}>
              <Icon
                source="gamepad-variant-outline"
                size={14}
                color={online ? ONLINE_COLOR : textMuted}
              />
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[
                  styles.activityText,
                  {color: online ? textPrimary : textMuted},
                ]}>
                {gameActivity}
              </Text>
            </View>
          ) : null}

          {lastSeen ? (
            <Text
              numberOfLines={1}
              style={[styles.lastSeenText, {color: textMuted}]}>
              {lastSeen}
            </Text>
          ) : online && !gameActivity ? (
            <Text
              numberOfLines={1}
              style={[styles.lastSeenText, {color: ONLINE_COLOR}]}>
              Online
            </Text>
          ) : null}
        </View>
      </Pressable>
    );
  },
);

const FILTER_ORDER: FriendFilter[] = ['all', 'online', 'offline'];

function FriendsScreen({navigation}: any) {
  const {t} = useTranslation();
  const theme = useTheme();
  const isLight = !theme.dark;
  const insets = useSafeAreaInsets();
  const {width, height} = useWindowDimensions();
  const isTv = Platform.isTV;
  const isLandscape = width > height;
  const numColumns = isTv || width >= 900 ? 2 : 1;

  // Dynamic theme tokens directly from the app's active Paper theme
  const primaryColor = theme.colors.primary;
  const bgColor = theme.colors.background;
  const surfaceColor = isLight
    ? theme.colors.elevation?.level1 || theme.colors.surface
    : theme.colors.elevation?.level2 || theme.colors.surfaceVariant;
  const textPrimary = theme.colors.onBackground;
  const textMuted = theme.colors.onSurfaceVariant;
  const borderColor = withAlpha(theme.colors.onBackground, isLight ? 0.1 : 0.08);
  const offlineDotColor = withAlpha(
    theme.colors.onSurfaceVariant,
    isLight ? 0.45 : 0.55,
  );
  const activeTabBg = withAlpha(primaryColor, isLight ? 0.14 : 0.2);
  const activeTabBorder = withAlpha(primaryColor, isLight ? 0.35 : 0.42);

  const [loading, setLoading] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [friends, setFriends] = React.useState<any[]>([]);
  const [filter, setFilter] = React.useState<FriendFilter>('all');
  const [sortBy, setSortBy] = React.useState<FriendSort>('status');
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [menuVisible, setMenuVisible] = React.useState(false);
  const [menuFocusedIndex, setMenuFocusedIndex] = React.useState(0);
  const [isGamepadActive, setIsGamepadActive] = useGamepadActiveState();
  const [focusedIndex, setFocusedIndex] = React.useState(0);

  const listRef = React.useRef<FlatList>(null);
  const searchInputRef = React.useRef<TextInput>(null);
  const timerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const webToken = useSelector((state: any) => state.webToken);

  // Use custom Friends header instead of the default stack header
  React.useLayoutEffect(() => {
    navigation.setOptions({headerShown: false});
  }, [navigation]);

  const fetchFriendsList = React.useCallback(
    async (mode: 'initial' | 'refresh' | 'silent' = 'silent') => {
      if (mode === 'initial') {
        setLoading(true);
        setError(null);
      } else if (mode === 'refresh') {
        setRefreshing(true);
        setError(null);
      }
      try {
        const webApi = new WebApi(webToken);
        const data: any = await webApi.getFriends();
        setFriends(Array.isArray(data) ? data : []);
        if (mode !== 'silent') {
          setError(null);
        }
      } catch (e: any) {
        log.error('GetFriends error:', e);
        if (mode !== 'silent') {
          setError(
            t('Failed to load friends. Please try again.', {
              defaultValue: 'Failed to load friends. Please try again.',
            }),
          );
        }
      } finally {
        if (mode === 'initial') {
          setLoading(false);
        } else if (mode === 'refresh') {
          setRefreshing(false);
        }
      }
    },
    [webToken, t],
  );

  React.useEffect(() => {
    fetchFriendsList('initial');
    timerRef.current = setInterval(() => {
      fetchFriendsList('silent');
    }, 30 * 1000);
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [fetchFriendsList]);

  React.useEffect(() => {
    if (searchOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
    }
  }, [searchOpen]);

  const counts = React.useMemo(() => {
    let online = 0;
    for (const f of friends) {
      if (isFriendOnline(f)) {
        online += 1;
      }
    }
    return {
      all: friends.length,
      online,
      offline: friends.length - online,
    };
  }, [friends]);

  const visibleFriends = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = friends.filter(item => {
      const online = isFriendOnline(item);
      if (filter === 'online' && !online) {
        return false;
      }
      if (filter === 'offline' && online) {
        return false;
      }
      if (query) {
        const hay = [
          item?.modernGamertag,
          item?.displayName,
          item?.realName,
          getGameActivity(item),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(query);
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'name') {
        return getPrimaryGamertag(a).localeCompare(getPrimaryGamertag(b));
      }
      if (sortBy === 'lastSeen') {
        const aOn = isFriendOnline(a) ? 1 : 0;
        const bOn = isFriendOnline(b) ? 1 : 0;
        if (aOn !== bOn) {
          return bOn - aOn;
        }
        return getLastSeenTimestamp(b) - getLastSeenTimestamp(a);
      }
      // Default: online first, then game activity, then most recent / name
      const aOn = isFriendOnline(a) ? 1 : 0;
      const bOn = isFriendOnline(b) ? 1 : 0;
      if (aOn !== bOn) {
        return bOn - aOn;
      }
      const aGame = getGameActivity(a) ? 1 : 0;
      const bGame = getGameActivity(b) ? 1 : 0;
      if (aGame !== bGame) {
        return bGame - aGame;
      }
      return getPrimaryGamertag(a).localeCompare(getPrimaryGamertag(b));
    });
    return sorted;
  }, [friends, filter, searchQuery, sortBy]);

  React.useEffect(() => {
    setFocusedIndex(0);
  }, [filter, searchQuery, sortBy]);

  React.useEffect(() => {
    if (visibleFriends.length === 0) {
      return;
    }
    setFocusedIndex(prev => Math.min(prev, visibleFriends.length - 1));
  }, [visibleFriends.length]);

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
    navigation.goBack();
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
        fetchFriendsList('refresh');
      } else if (index === 1) {
        setSortBy('status');
      } else if (index === 2) {
        setSortBy('name');
      } else if (index === 3) {
        setSortBy('lastSeen');
      }
    },
    [fetchFriendsList],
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
        Math.min(Math.max(0, visibleFriends.length - 1), prev + numColumns),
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
          Math.min(Math.max(0, visibleFriends.length - 1), prev + 1),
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
        Math.min(Math.max(0, visibleFriends.length - 1), prev + 5 * numColumns),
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
        Math.min(Math.max(0, visibleFriends.length - 1), prev + 2 * numColumns),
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
      visibleFriends.length > 0 &&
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
        // Fallback handled by onScrollToIndexFailed
      }
    }
  }, [focusedIndex, isGamepadActive, isTv, visibleFriends.length, numColumns]);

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
    key: FriendFilter;
    label: string;
    count: number;
  }> = [
    {key: 'all', label: t('All', {defaultValue: 'All'}), count: counts.all},
    {
      key: 'online',
      label: t('Online', {defaultValue: 'Online'}),
      count: counts.online,
    },
    {
      key: 'offline',
      label: t('Offline', {defaultValue: 'Offline'}),
      count: counts.offline,
    },
  ];

  const emptyMessage = searchQuery.trim()
    ? t('No matching friends found.', {
        defaultValue: 'No matching friends found.',
      })
    : filter === 'online'
    ? t('No friends online right now.', {
        defaultValue: 'No friends online right now.',
      })
    : filter === 'offline'
    ? t('No offline friends.', {defaultValue: 'No offline friends.'})
    : t('Your friends list is empty.', {
        defaultValue: 'Your friends list is empty.',
      });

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
            {t('Friends', {defaultValue: 'Friends'})}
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
              leadingIcon={sortBy === 'status' ? 'check' : 'account-clock'}
              title={t('Sort: Status', {defaultValue: 'Sort: Status'})}
              titleStyle={{
                color: sortBy === 'status' ? primaryColor : textPrimary,
              }}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 1
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(1)}
            />
            <Menu.Item
              leadingIcon={sortBy === 'name' ? 'check' : 'sort-alphabetical-variant'}
              title={t('Sort: Name', {defaultValue: 'Sort: Name'})}
              titleStyle={{
                color: sortBy === 'name' ? primaryColor : textPrimary,
              }}
              style={
                (isGamepadActive || isTv) && menuFocusedIndex === 2
                  ? {backgroundColor: activeTabBg}
                  : undefined
              }
              onPress={() => executeMenuAction(2)}
            />
            <Menu.Item
              leadingIcon={sortBy === 'lastSeen' ? 'check' : 'clock-outline'}
              title={t('Sort: Last seen', {defaultValue: 'Sort: Last seen'})}
              titleStyle={{
                color: sortBy === 'lastSeen' ? primaryColor : textPrimary,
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
          style={[
            styles.searchWrap,
            {paddingHorizontal: horizontalPadding},
          ]}>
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
              placeholder={t('Search friends', {
                defaultValue: 'Search friends',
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

      {/* Filter Tabs: All / Online / Offline */}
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

      {/* Content states */}
      {loading && friends.length === 0 ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={primaryColor} />
          <Text style={[styles.stateText, {color: textMuted}]}>
            {t('Loading...', {defaultValue: 'Loading...'})}
          </Text>
        </View>
      ) : error && friends.length === 0 ? (
        <View style={styles.centerState}>
          <Icon source="alert-circle-outline" size={40} color={textMuted} />
          <Text style={[styles.stateText, {color: textMuted}]}>{error}</Text>
          <Pressable
            focusable={true}
            accessibilityRole="button"
            onPress={() => fetchFriendsList('initial')}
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
      ) : visibleFriends.length === 0 ? (
        <View style={styles.centerState}>
          <Icon
            source={
              searchQuery.trim()
                ? 'account-search-outline'
                : 'account-group-outline'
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
          key={`friends_cols_${numColumns}`}
          ref={listRef}
          data={visibleFriends}
          numColumns={numColumns}
          keyExtractor={(item, idx) => String(item?.xuid || idx)}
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
          initialNumToRender={12}
          windowSize={7}
          onScrollToIndexFailed={({index}) => {
            listRef.current?.scrollToOffset({
              offset: Math.max(0, index * 78),
              animated: true,
            });
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchFriendsList('refresh')}
              colors={[primaryColor]}
              tintColor={primaryColor}
            />
          }
          renderItem={({item, index}) => {
            const isFocused =
              (isGamepadActive || isTv) && focusedIndex === index;
            return (
              <View style={numColumns > 1 ? styles.gridItemWrap : undefined}>
                <FriendCard
                  userinfo={item}
                  isFocused={isFocused}
                  isTv={isTv}
                  surfaceColor={surfaceColor}
                  textPrimary={textPrimary}
                  textMuted={textMuted}
                  borderColor={borderColor}
                  primaryColor={primaryColor}
                  offlineDotColor={offlineDotColor}
                  onPress={() => setFocusedIndex(index)}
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
  onlineRail: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  avatarWrap: {
    position: 'relative',
    flexShrink: 0,
  },
  avatarImage: {
    overflow: 'hidden',
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    fontSize: 15,
    fontWeight: '700',
  },
  statusDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    borderWidth: 2,
  },
  identityCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    gap: 2,
  },
  gamertag: {
    fontSize: 15,
    fontWeight: '600',
  },
  gamertagTv: {
    fontSize: 17,
  },
  secondaryText: {
    fontSize: 12,
    fontWeight: '400',
  },
  statusCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    flexShrink: 1,
    maxWidth: '46%',
    gap: 3,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  activityText: {
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
  },
  lastSeenText: {
    fontSize: 11,
    fontWeight: '400',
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

export default FriendsScreen;
