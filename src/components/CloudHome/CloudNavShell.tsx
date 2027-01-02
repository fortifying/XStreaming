import React from 'react';
import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import Svg, {Defs, LinearGradient, Rect, Stop} from 'react-native-svg';
import {Icon, useTheme} from 'react-native-paper';
import {useTranslation} from 'react-i18next';
import XboxLogo from '../XboxLogo';
import {CLOUD_PALETTE, CloudLayoutMetrics} from './layoutMetrics';

export type CloudNavKey = 'home' | 'gamepass' | 'favorites' | 'friends' | 'more';

interface NavItemDef {
  key: CloudNavKey;
  labelKey: string;
  fallbackLabel: string;
  icon: string;
  iconActive: string;
}

const PRIMARY_NAV_ITEMS: NavItemDef[] = [
  {
    key: 'home',
    labelKey: 'Home',
    fallbackLabel: 'Home',
    icon: 'home-outline',
    iconActive: 'home',
  },
  {
    key: 'gamepass',
    labelKey: 'Game Pass',
    fallbackLabel: 'Game Pass',
    icon: 'gamepad-square-outline',
    iconActive: 'gamepad-square',
  },
  {
    key: 'favorites',
    labelKey: 'Stars',
    fallbackLabel: 'Favorites',
    icon: 'bookmark-multiple-outline',
    iconActive: 'bookmark-multiple',
  },
  {
    key: 'friends',
    labelKey: 'Friends',
    fallbackLabel: 'Friends',
    icon: 'account-group-outline',
    iconActive: 'account-group',
  },
];

interface CloudSidebarProps {
  layout: CloudLayoutMetrics;
  activeKey: CloudNavKey;
  focusedKey?: CloudNavKey | null;
  onSelect: (key: CloudNavKey) => void;
  accentColor: string;
  gamerpic?: string;
  gamertag?: string;
  tierTint?: string;
  onProfilePress?: () => void;
  showNavHints?: boolean;
}

export const CloudSidebar: React.FC<CloudSidebarProps> = React.memo(
  ({
    layout,
    activeKey,
    focusedKey = null,
    onSelect,
    accentColor,
    gamerpic,
    gamertag,
    tierTint,
    onProfilePress,
    showNavHints = false,
  }) => {
    const theme = useTheme();
    const isLight = !theme.dark;
    const {t} = useTranslation();

    const iconSize = layout.isTvMode ? 26 : layout.sidebarIconOnly ? 22 : 23;
    const logoSize = layout.isTvMode ? 36 : layout.sidebarIconOnly ? 28 : 30;
    const avatarSize = layout.isTvMode ? 44 : layout.sidebarIconOnly ? 34 : 38;
    const ringColor = tierTint || accentColor;
    const textColor = isLight ? '#111827' : CLOUD_PALETTE.textPrimary;
    const mutedColor = isLight ? '#4B5563' : CLOUD_PALETTE.textSecondary;

    return (
      <View
        style={[
          styles.sidebar,
          isLight && styles.sidebarLight,
          {
            width: layout.sidebarWidth + layout.safeLeft,
            paddingLeft: layout.safeLeft,
            paddingTop: layout.sidebarIconOnly
              ? Math.max(layout.safeTop, 6)
              : Math.max(layout.safeTop, 14),
            paddingBottom: Math.max(layout.safeBottom, 12),
          },
        ]}>
        <Pressable
          focusable={true}
          accessibilityRole="button"
          accessibilityLabel={
            gamertag || t('Profile', {defaultValue: 'Profile'})
          }
          onPress={onProfilePress || (() => onSelect('friends'))}
          style={({pressed, focused}: any) => [
            styles.avatarSlot,
            layout.sidebarIconOnly && styles.avatarSlotCompact,
            {
              width: avatarSize + 6,
              height: avatarSize + 6,
              borderRadius: Math.round((avatarSize + 6) / 2),
              borderColor: focused ? accentColor : ringColor + '66',
              backgroundColor: isLight ? '#E5E7EB' : CLOUD_PALETTE.surface,
            },
            focused && styles.avatarSlotFocused,
            pressed && styles.pressed,
          ]}>
          <View
            style={{
              width: avatarSize,
              height: avatarSize,
              borderRadius: Math.round(avatarSize / 2),
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isLight ? '#E5E7EB' : CLOUD_PALETTE.surface,
            }}>
            {gamerpic ? (
              <Image
                source={{uri: gamerpic}}
                resizeMode="cover"
                fadeDuration={0}
                style={{
                  width: avatarSize,
                  height: avatarSize,
                  borderRadius: Math.round(avatarSize / 2),
                }}
              />
            ) : (
              <XboxLogo
                size={logoSize}
                color={isLight ? '#107C10' : ringColor}
              />
            )}
          </View>
        </Pressable>

        <View
          style={[
            styles.sidebarNavGroup,
            layout.sidebarIconOnly && styles.sidebarNavGroupCompact,
          ]}>
          {showNavHints && (
            <View
              style={[
                styles.navHintBadge,
                isLight && styles.navHintBadgeLight,
              ]}>
              <Text
                style={[
                  styles.navHintBadgeText,
                  isLight && styles.navHintBadgeTextLight,
                ]}>
                LB
              </Text>
            </View>
          )}
          {PRIMARY_NAV_ITEMS.map(item => {
            const isActive = activeKey === item.key;
            const isFocused = focusedKey === item.key;
            return (
              <Pressable
                key={item.key}
                focusable={true}
                accessibilityRole="button"
                accessibilityLabel={t(item.labelKey, {
                  defaultValue: item.fallbackLabel,
                })}
                accessibilityState={{selected: isActive}}
                onPress={() => onSelect(item.key)}
                style={({pressed, focused}: any) => {
                  const showFocus = isFocused || focused;
                  return [
                    styles.sidebarItem,
                    layout.sidebarIconOnly && styles.sidebarItemCompact,
                    layout.isTvMode && styles.sidebarItemTv,
                    isActive && {
                      backgroundColor: accentColor + (isLight ? '1E' : '24'),
                      borderColor: accentColor + (isLight ? '40' : '45'),
                    },
                    showFocus && [
                      styles.navItemFocused,
                      {
                        borderColor: accentColor,
                        backgroundColor: accentColor + '22',
                      },
                    ],
                    pressed && styles.pressed,
                  ];
                }}>
                <Icon
                  source={isActive ? item.iconActive : item.icon}
                  size={iconSize}
                  color={isActive ? accentColor : mutedColor}
                />
                {!layout.sidebarIconOnly && (
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.sidebarLabel,
                      layout.isTvMode && styles.sidebarLabelTv,
                      {color: isActive ? textColor : mutedColor},
                      isActive && styles.sidebarLabelActive,
                    ]}>
                    {t(item.labelKey, {defaultValue: item.fallbackLabel})}
                  </Text>
                )}
              </Pressable>
            );
          })}
          {showNavHints && (
            <View
              style={[
                styles.navHintBadge,
                isLight && styles.navHintBadgeLight,
              ]}>
              <Text
                style={[
                  styles.navHintBadgeText,
                  isLight && styles.navHintBadgeTextLight,
                ]}>
                RB
              </Text>
            </View>
          )}
        </View>

        <Pressable
          focusable={true}
          accessibilityRole="button"
          accessibilityLabel={t('More', {defaultValue: 'More'})}
          onPress={() => onSelect('more')}
          style={({pressed, focused}: any) => {
            const showFocus = focusedKey === 'more' || focused;
            return [
              styles.moreButton,
              layout.isTvMode && styles.moreButtonTv,
              isLight && styles.moreButtonLight,
              showFocus && [
                styles.navItemFocused,
                {
                  borderColor: accentColor,
                  backgroundColor: accentColor + '22',
                },
              ],
              pressed && styles.pressed,
            ];
          }}>
          <Icon
            source="dots-horizontal"
            size={layout.isTvMode ? 24 : 20}
            color={mutedColor}
          />
        </Pressable>
      </View>
    );
  },
);

interface CloudBottomNavProps {
  layout: CloudLayoutMetrics;
  activeKey: CloudNavKey;
  focusedKey?: CloudNavKey | null;
  onSelect: (key: CloudNavKey) => void;
  onSearchPress?: () => void;
  isSearchFocused?: boolean;
  isSearchActive?: boolean;
  accentColor: string;
  showNavHints?: boolean;
  footerHints?: {button: string; label: string}[];
}

export const CloudBottomNav: React.FC<CloudBottomNavProps> = React.memo(
  ({
    layout,
    activeKey,
    focusedKey = null,
    onSelect,
    onSearchPress,
    isSearchFocused = false,
    isSearchActive = false,
    accentColor,
    showNavHints = false,
    footerHints,
  }) => {
    const theme = useTheme();
    const isLight = !theme.dark;
    const {t} = useTranslation();
    const mutedColor = isLight ? '#4B5563' : CLOUD_PALETTE.textSecondary;
    const scrimColor = isLight ? '#F1F3F6' : CLOUD_PALETTE.bg;
    const microHints = React.useMemo(() => {
      if (!showNavHints || !footerHints?.length) {
        return [];
      }
      return footerHints
        .filter(h => !(onSearchPress && h.button === 'Y'))
        .slice(0, 4);
    }, [showNavHints, footerHints, onSearchPress]);
    const bottomPad = Math.max(layout.safeBottom, microHints.length > 0 ? 8 : 12);

    return (
      <View
        pointerEvents="box-none"
        style={[
          styles.floatingDockOverlay,
          {
            paddingBottom: bottomPad,
            paddingLeft: Math.max(layout.safeLeft, 14),
            paddingRight: Math.max(layout.safeRight, 14),
          },
        ]}>
        <View
          pointerEvents="none"
          renderToHardwareTextureAndroid={true}
          style={styles.floatingDockScrim}>
          <Svg width="100%" height="100%" pointerEvents="none">
            <Defs>
              <LinearGradient id="bottomDockScrim" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={scrimColor} stopOpacity="0" />
                <Stop offset="0.52" stopColor={scrimColor} stopOpacity="0.68" />
                <Stop offset="1" stopColor={scrimColor} stopOpacity="0.96" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#bottomDockScrim)" />
          </Svg>
        </View>

        <View pointerEvents="box-none" style={styles.floatingDockRow}>
          <View
            style={[
              styles.floatingPill,
              isLight && styles.floatingPillLight,
            ]}>
            {showNavHints && (
              <View
                style={[
                  styles.navHintBadgeBottom,
                  isLight && styles.navHintBadgeLight,
                ]}>
                <Text
                  style={[
                    styles.navHintBadgeText,
                    isLight && styles.navHintBadgeTextLight,
                  ]}>
                  LB
                </Text>
              </View>
            )}
            {PRIMARY_NAV_ITEMS.map(item => {
              const isActive = activeKey === item.key;
              const isFocused = focusedKey === item.key;
              return (
                <Pressable
                  key={item.key}
                  focusable={true}
                  accessibilityRole="tab"
                  accessibilityLabel={t(item.labelKey, {
                    defaultValue: item.fallbackLabel,
                  })}
                  accessibilityState={{selected: isActive}}
                  onPress={() => onSelect(item.key)}
                  style={({pressed, focused}: any) => [
                    styles.floatingTabItem,
                    isActive
                      ? [
                          styles.floatingTabItemActive,
                          {
                            backgroundColor:
                              accentColor + (isLight ? '1F' : '26'),
                          },
                        ]
                      : styles.floatingTabItemInactive,
                    (isFocused || focused) && [
                      styles.bottomNavItemFocused,
                      {borderColor: accentColor},
                    ],
                    pressed && styles.pressed,
                  ]}>
                  <Icon
                    source={isActive ? item.iconActive : item.icon}
                    size={20}
                    color={isActive ? accentColor : mutedColor}
                  />
                  {isActive && (
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.floatingTabLabel,
                        {color: accentColor},
                      ]}>
                      {t(item.labelKey, {defaultValue: item.fallbackLabel})}
                    </Text>
                  )}
                </Pressable>
              );
            })}
            {showNavHints && (
              <View
                style={[
                  styles.navHintBadgeBottom,
                  isLight && styles.navHintBadgeLight,
                ]}>
                <Text
                  style={[
                    styles.navHintBadgeText,
                    isLight && styles.navHintBadgeTextLight,
                  ]}>
                  RB
                </Text>
              </View>
            )}
          </View>

          {onSearchPress && (
            <Pressable
              focusable={true}
              accessibilityRole="button"
              accessibilityLabel={t('Search', {defaultValue: 'Search'})}
              onPress={onSearchPress}
              style={({pressed, focused}: any) => [
                styles.floatingSearchBtn,
                isLight && styles.floatingSearchBtnLight,
                isSearchActive && {
                  borderColor: accentColor + '80',
                  backgroundColor: isLight
                    ? '#FFFFFF'
                    : 'rgba(24, 30, 40, 0.96)',
                },
                (isSearchFocused || focused) && [
                  styles.floatingSearchBtnFocused,
                  {borderColor: accentColor},
                ],
                pressed && styles.pressed,
              ]}>
              <Icon
                source="magnify"
                size={21}
                color={
                  isSearchActive
                    ? accentColor
                    : isLight
                    ? '#111827'
                    : CLOUD_PALETTE.textPrimary
                }
              />
              {showNavHints && (
                <View
                  style={[
                    styles.searchHintBadge,
                    isLight && styles.navHintBadgeLight,
                  ]}>
                  <Text
                    style={[
                      styles.searchHintText,
                      isLight && styles.navHintBadgeTextLight,
                    ]}>
                    Y
                  </Text>
                </View>
              )}
            </Pressable>
          )}
        </View>

        {microHints.length > 0 && (
          <View pointerEvents="none" style={styles.microHintStrip}>
            {microHints.map((hint, idx) => {
              const glyph = hint.button === 'MENU' ? '≡' : hint.button;
              return (
                <View
                  key={`${hint.button}_${idx}`}
                  style={styles.microHintItem}>
                  <View
                    style={[
                      styles.microHintKeycap,
                      isLight && styles.microHintKeycapLight,
                    ]}>
                    <Text
                      style={[
                        styles.microHintKeycapText,
                        isLight && styles.microHintKeycapTextLight,
                      ]}>
                      {glyph}
                    </Text>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.microHintLabel,
                      isLight && styles.microHintLabelLight,
                    ]}>
                    {hint.label}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  sidebar: {
    backgroundColor: 'rgba(13, 16, 22, 0.98)',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sidebarLight: {
    backgroundColor: '#FFFFFF',
    borderRightColor: 'rgba(17, 24, 39, 0.09)',
  },
  avatarSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    overflow: 'hidden',
    marginBottom: 4,
  },
  avatarSlotCompact: {
    marginBottom: 2,
  },
  avatarSlotFocused: {
    borderWidth: 2,
    transform: [{scale: 1.02}],
  },
  sidebarNavGroup: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 6,
  },
  sidebarNavGroupCompact: {
    gap: 6,
    paddingHorizontal: 6,
  },
  sidebarItem: {
    width: '100%',
    minHeight: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    gap: 4,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  sidebarItemCompact: {
    minHeight: 42,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 0,
  },
  sidebarItemTv: {
    minHeight: 68,
    borderRadius: 16,
    paddingVertical: 10,
    gap: 6,
  },
  sidebarLabel: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
  },
  sidebarLabelTv: {
    fontSize: 12,
  },
  sidebarLabelActive: {
    fontWeight: '600',
  },
  moreButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: CLOUD_PALETTE.border,
    backgroundColor: CLOUD_PALETTE.surface,
  },
  moreButtonTv: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  moreButtonLight: {
    backgroundColor: '#F1F3F6',
    borderColor: 'rgba(17, 24, 39, 0.12)',
  },
  navItemFocused: {
    borderWidth: 2,
    backgroundColor: 'transparent',
  },
  floatingDockOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 28,
    zIndex: 25,
  },
  floatingDockScrim: {
    ...StyleSheet.absoluteFillObject,
  },
  floatingDockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  floatingPill: {
    flex: 1,
    height: 56,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 2,
    backgroundColor: 'rgba(20, 24, 33, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    elevation: 10,
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.36,
    shadowRadius: 14,
  },
  floatingPillLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderColor: 'rgba(17, 24, 39, 0.10)',
    elevation: 8,
    shadowOpacity: 0.14,
  },
  floatingTabItem: {
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  floatingTabItemActive: {
    paddingHorizontal: 13,
    flexShrink: 1,
  },
  floatingTabItemInactive: {
    flex: 1,
    minWidth: 38,
  },
  floatingTabLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  floatingSearchBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20, 24, 33, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    elevation: 10,
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.36,
    shadowRadius: 14,
  },
  floatingSearchBtnLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderColor: 'rgba(17, 24, 39, 0.10)',
    elevation: 8,
    shadowOpacity: 0.14,
  },
  floatingSearchBtnFocused: {
    borderWidth: 2,
    transform: [{scale: 1.04}],
  },
  searchHintBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    minWidth: 14,
    height: 14,
    paddingHorizontal: 3,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  searchHintText: {
    color: '#F5F5F5',
    fontSize: 8.5,
    fontWeight: '700',
  },
  microHintStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 8,
    marginTop: 7,
  },
  microHintItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
    minWidth: 0,
  },
  microHintKeycap: {
    minWidth: 15,
    height: 15,
    paddingHorizontal: 3,
    borderRadius: 7.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  microHintKeycapLight: {
    backgroundColor: 'rgba(17, 24, 39, 0.10)',
  },
  microHintKeycapText: {
    color: '#E5E7EB',
    fontSize: 8.5,
    fontWeight: '700',
    lineHeight: 11,
  },
  microHintKeycapTextLight: {
    color: '#1F2937',
  },
  microHintLabel: {
    color: 'rgba(229, 231, 235, 0.72)',
    fontSize: 10,
    fontWeight: '500',
    flexShrink: 1,
  },
  microHintLabelLight: {
    color: '#4B5563',
  },
  bottomNavItemFocused: {
    borderWidth: 1.5,
  },
  navHintBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    marginVertical: 2,
  },
  navHintBadgeBottom: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    marginHorizontal: 2,
  },
  navHintBadgeLight: {
    backgroundColor: 'rgba(17, 24, 39, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(17, 24, 39, 0.10)',
  },
  navHintBadgeText: {
    color: '#F5F5F5',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  navHintBadgeTextLight: {
    color: '#1F2937',
  },
  pressed: {
    opacity: 0.78,
  },
});
