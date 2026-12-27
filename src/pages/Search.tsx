import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {Icon, useTheme} from 'react-native-paper';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTranslation} from 'react-i18next';
import {
  useGamepadActiveState,
  useGamepadNavigation,
} from '../utils/useGamepadNavigation';
import GamepadFooterHints, {
  GamepadHintItem,
} from '../components/GamepadFooterHints';

type SearchFocusTarget = 'input' | 'confirm' | 'back';

interface SearchScreenProps {
  navigation: any;
  route: {
    params?: {
      keyword?: string;
    };
  };
}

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

function SearchScreen({navigation, route}: SearchScreenProps) {
  const {t} = useTranslation();
  const theme = useTheme();
  const isLight = !theme.dark;
  const insets = useSafeAreaInsets();
  const {width, height} = useWindowDimensions();
  const isTv = Platform.isTV;
  const isLandscape = width > height;

  const primaryColor = theme.colors.primary;
  const bgColor = theme.colors.background;
  const surfaceColor = isLight
    ? theme.colors.elevation?.level1 || theme.colors.surface
    : theme.colors.elevation?.level2 || theme.colors.surfaceVariant;
  const textPrimary = theme.colors.onBackground;
  const textMuted = theme.colors.onSurfaceVariant;
  const borderColor = withAlpha(
    theme.colors.onBackground,
    isLight ? 0.12 : 0.1,
  );

  const [keyword, setKeyword] = useState<string>('');
  const [isGamepadActive, setIsGamepadActive] = useGamepadActiveState();
  const [focusedItem, setFocusedItem] = useState<SearchFocusTarget>('input');
  const searchInputRef = useRef<TextInput>(null);

  useLayoutEffect(() => {
    navigation.setOptions?.({headerShown: false});
  }, [navigation]);

  useEffect(() => {
    if (route.params?.keyword) {
      setKeyword(route.params.keyword);
    }
  }, [route.params?.keyword]);

  const handleConfirm = useCallback(() => {
    Keyboard.dismiss();
    navigation.navigate({
      name: 'Cloud',
      params: {keyword},
      merge: true,
    });
  }, [keyword, navigation]);

  const handleBack = useCallback(() => {
    Keyboard.dismiss();
    navigation.goBack();
  }, [navigation]);

  const handleClear = useCallback(() => {
    setKeyword('');
  }, []);

  const handleTouchDeactivate = useCallback(() => {
    if (!isTv) {
      setIsGamepadActive(false);
    }
  }, [isTv, setIsGamepadActive]);

  useGamepadNavigation({
    onDown: () => {
      Keyboard.dismiss();
      if (focusedItem === 'input') {
        setFocusedItem('confirm');
      } else if (focusedItem === 'confirm') {
        setFocusedItem('back');
      }
    },
    onUp: () => {
      Keyboard.dismiss();
      if (focusedItem === 'back') {
        setFocusedItem('confirm');
      } else if (focusedItem === 'confirm') {
        setFocusedItem('input');
      }
    },
    onSelect: () => {
      if (focusedItem === 'input') {
        searchInputRef.current?.focus();
      } else if (focusedItem === 'confirm') {
        handleConfirm();
      } else if (focusedItem === 'back') {
        handleBack();
      }
    },
    onActionX: () => {
      if (keyword) {
        handleClear();
      }
    },
    onBack: handleBack,
  });

  const gamepadHints: GamepadHintItem[] = useMemo(() => {
    const hints: GamepadHintItem[] = [];
    if (focusedItem === 'input') {
      hints.push({button: 'A', label: t('Search', {defaultValue: 'Search'})});
    } else if (focusedItem === 'confirm') {
      hints.push({button: 'A', label: t('Confirm', {defaultValue: 'Confirm'})});
    } else {
      hints.push({button: 'A', label: t('Back', {defaultValue: 'Back'})});
    }
    if (keyword.length > 0) {
      hints.push({button: 'X', label: t('Clear', {defaultValue: 'Clear'})});
    }
    hints.push({button: 'B', label: t('Back', {defaultValue: 'Back'})});
    return hints;
  }, [focusedItem, keyword, t]);

  const isInputFocused = (isGamepadActive || isTv) && focusedItem === 'input';
  const isConfirmFocused =
    (isGamepadActive || isTv) && focusedItem === 'confirm';
  const isBackFocused = (isGamepadActive || isTv) && focusedItem === 'back';
  const horizontalPadding = isTv ? 28 : isLandscape ? 20 : 16;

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
      onTouchStart={handleTouchDeactivate}>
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
        <Pressable
          focusable={true}
          accessibilityRole="button"
          accessibilityLabel={t('Back', {defaultValue: 'Back'})}
          onPress={handleBack}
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
          {t('Search', {defaultValue: 'Search'})}
        </Text>
      </View>

      {/* Form */}
      <View
        style={[
          styles.container,
          {paddingHorizontal: horizontalPadding},
          isLandscape && styles.containerLandscape,
        ]}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: surfaceColor,
              borderColor: isInputFocused ? primaryColor : borderColor,
              borderWidth: isInputFocused ? 2 : 1,
            },
          ]}>
          <Icon source="magnify" size={20} color={textMuted} />
          <TextInput
            ref={searchInputRef}
            autoFocus={!isTv}
            placeholder={t('Search games', {defaultValue: 'Search games'})}
            placeholderTextColor={textMuted}
            style={[styles.searchInput, {color: textPrimary}]}
            onChangeText={setKeyword}
            value={keyword}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            onSubmitEditing={handleConfirm}
            onFocus={() => {
              if (isGamepadActive) {
                setFocusedItem('input');
              }
            }}
          />
          {keyword.length > 0 && (
            <Pressable
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('Clear', {defaultValue: 'Clear'})}
              onPress={handleClear}>
              <Icon source="close-circle" size={18} color={textMuted} />
            </Pressable>
          )}
        </View>

        <View style={styles.actionsWrap}>
          <Pressable
            focusable={true}
            accessibilityRole="button"
            onPress={handleConfirm}
            style={({pressed}) => [
              styles.primaryBtn,
              {
                backgroundColor: primaryColor,
                borderColor: isConfirmFocused
                  ? isLight
                    ? '#111827'
                    : '#FFFFFF'
                  : 'transparent',
                borderWidth: isConfirmFocused ? 2 : 0,
              },
              pressed && styles.pressed,
            ]}>
            <Text
              style={[
                styles.primaryBtnText,
                {color: theme.colors.onPrimary || '#FFFFFF'},
              ]}>
              {t('Confirm', {defaultValue: 'Confirm'})}
            </Text>
          </Pressable>

          <Pressable
            focusable={true}
            accessibilityRole="button"
            onPress={handleBack}
            style={({pressed}) => [
              styles.secondaryBtn,
              {
                backgroundColor: surfaceColor,
                borderColor: isBackFocused ? primaryColor : borderColor,
                borderWidth: isBackFocused ? 2 : 1,
              },
              pressed && styles.pressed,
            ]}>
            <Text style={[styles.secondaryBtnText, {color: textPrimary}]}>
              {t('Back', {defaultValue: 'Back'})}
            </Text>
          </Pressable>
        </View>
      </View>

      <GamepadFooterHints
        visible={isGamepadActive || isTv}
        hints={gamepadHints}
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
    gap: 8,
    paddingTop: 10,
    paddingBottom: 8,
  },
  headerCompact: {
    paddingTop: 6,
    paddingBottom: 4,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  headerTitleTv: {
    fontSize: 26,
  },
  container: {
    paddingTop: 12,
    width: '100%',
  },
  containerLandscape: {
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
    paddingTop: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  actionsWrap: {
    marginTop: 16,
    gap: 10,
  },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryBtn: {
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.85,
  },
});

export default SearchScreen;
