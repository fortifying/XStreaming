import React from 'react';
import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import {Icon, useTheme} from 'react-native-paper';
import {useTranslation} from 'react-i18next';
import XboxLogo from '../XboxLogo';
import {CLOUD_PALETTE, CloudLayoutMetrics} from './layoutMetrics';

export type CloudNavKey = 'home' | 'gamepass' | 'library' | 'friends' | 'more';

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
    key: 'library',
    labelKey: 'Library',
    fallbackLabel: 'Library',
    icon: 'bookshelf',
    iconActive: 'bookshelf',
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
  }) => {
    const theme = useTheme();
    const isLight = !theme.dark;
    const {t} = useTranslation();

    const iconSize = layout.isTvMode ? 26 : layout.sidebarIconOnly ? 22 : 23;
    const logoSize = layout.isTvMode ? 36 : layout.sidebarIconOnly ? 28 : 30;
    const avatarSize = layout.isTvMode ? 44 : layout.sidebarIconOnly ? 34 : 38;
    const ringColor = tierTint || accentColor;
    const textColor = isLight ? '#1F2937' : CLOUD_PALETTE.textPrimary;
    const mutedColor = isLight ? '#6B7280' : CLOUD_PALETTE.textSecondary;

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
              borderRadius: (avatarSize + 6) / 2,
              borderColor: focused
                ? isLight
                  ? accentColor
                  : '#39D353'
                : ringColor + '66',
            },
            focused && styles.avatarSlotFocused,
            pressed && styles.pressed,
          ]}>
          {gamerpic ? (
            <Image
              source={{uri: gamerpic}}
              style={{
                width: avatarSize,
                height: avatarSize,
                borderRadius: avatarSize / 2,
                backgroundColor: CLOUD_PALETTE.surface,
              }}
            />
          ) : (
            <XboxLogo size={logoSize} color={isLight ? '#107C10' : ringColor} />
          )}
        </Pressable>

        <View
          style={[
            styles.sidebarNavGroup,
            layout.sidebarIconOnly && styles.sidebarNavGroupCompact,
          ]}>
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
                      {borderColor: isLight ? accentColor : '#39D353'},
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
                {borderColor: isLight ? accentColor : '#39D353'},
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
  accentColor: string;
}

export const CloudBottomNav: React.FC<CloudBottomNavProps> = React.memo(
  ({layout, activeKey, focusedKey = null, onSelect, accentColor}) => {
    const theme = useTheme();
    const isLight = !theme.dark;
    const {t} = useTranslation();
    const mutedColor = isLight ? '#6B7280' : CLOUD_PALETTE.textSecondary;

    return (
      <View
        style={[
          styles.bottomNav,
          isLight && styles.bottomNavLight,
          {
            paddingBottom: Math.max(layout.safeBottom, 8),
            paddingLeft: layout.safeLeft,
            paddingRight: layout.safeRight,
            minHeight: layout.bottomNavHeight + layout.safeBottom,
          },
        ]}>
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
                styles.bottomNavItem,
                (isFocused || focused) && [
                  styles.bottomNavItemFocused,
                  {borderColor: isLight ? accentColor : '#39D353'},
                ],
                pressed && styles.pressed,
              ]}>
              <View
                style={[
                  styles.bottomNavIconWrap,
                  isActive && {
                    backgroundColor: accentColor + (isLight ? '1F' : '24'),
                  },
                ]}>
                <Icon
                  source={isActive ? item.iconActive : item.icon}
                  size={21}
                  color={isActive ? accentColor : mutedColor}
                />
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.bottomNavLabel,
                  {color: isActive ? accentColor : mutedColor},
                  isActive && styles.bottomNavLabelActive,
                ]}>
                {t(item.labelKey, {defaultValue: item.fallbackLabel})}
              </Text>
            </Pressable>
          );
        })}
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
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRightColor: 'rgba(0, 0, 0, 0.08)',
  },
  avatarSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    marginBottom: 4,
  },
  avatarSlotCompact: {
    marginBottom: 2,
  },
  avatarSlotFocused: {
    borderWidth: 2,
    transform: [{scale: 1.06}],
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
    fontSize: 10.5,
    fontWeight: '500',
    textAlign: 'center',
  },
  sidebarLabelTv: {
    fontSize: 12,
  },
  sidebarLabelActive: {
    fontWeight: '700',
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
    backgroundColor: '#F3F4F6',
    borderColor: 'rgba(0, 0, 0, 0.1)',
  },
  navItemFocused: {
    borderWidth: 2,
    backgroundColor: 'rgba(57, 211, 83, 0.14)',
  },
  bottomNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: 'rgba(16, 18, 24, 0.98)',
    borderTopWidth: 1,
    borderTopColor: CLOUD_PALETTE.border,
    paddingTop: 6,
    paddingHorizontal: 8,
  },
  bottomNavLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    borderTopColor: 'rgba(0, 0, 0, 0.08)',
  },
  bottomNavItem: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
    paddingVertical: 3,
  },
  bottomNavItemFocused: {
    borderWidth: 1.5,
  },
  bottomNavIconWrap: {
    minWidth: 52,
    height: 30,
    paddingHorizontal: 14,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bottomNavLabel: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  bottomNavLabelActive: {
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.78,
  },
});
