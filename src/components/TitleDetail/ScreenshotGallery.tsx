import React from 'react';
import {
  BackHandler,
  FlatList,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {Icon, Portal, useTheme} from 'react-native-paper';
import {useTranslation} from 'react-i18next';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  useGamepadActiveState,
  useGamepadNavigation,
} from '../../utils/useGamepadNavigation';
import GamepadFooterHints, {GamepadHintItem} from '../GamepadFooterHints';
import {withStoreImageWidth} from './titleDetailMedia';

interface ScreenshotGalleryProps {
  screenshots: string[];
  compact?: boolean;
  isLandscape?: boolean;
  focusedIndex?: number | null;
  openIndexRequest?: {index: number; token: number} | null;
}

const ScreenshotGallery: React.FC<ScreenshotGalleryProps> = ({
  screenshots,
  compact = false,
  isLandscape = false,
  focusedIndex = null,
  openIndexRequest = null,
}) => {
  const {t} = useTranslation();
  const insets = useSafeAreaInsets();
  const {width: screenWidth, height: screenHeight} = useWindowDimensions();
  const [viewerIndex, setViewerIndex] = React.useState<number | null>(null);
  const thumbListRef = React.useRef<FlatList<string>>(null);
  const modalListRef = React.useRef<FlatList<string>>(null);

  React.useEffect(() => {
    if (
      focusedIndex !== null &&
      focusedIndex >= 0 &&
      focusedIndex < screenshots.length
    ) {
      thumbListRef.current?.scrollToIndex({
        index: focusedIndex,
        animated: true,
        viewPosition: 0.5,
      });
    }
  }, [focusedIndex, screenshots.length]);

  React.useEffect(() => {
    if (
      openIndexRequest &&
      openIndexRequest.index >= 0 &&
      openIndexRequest.index < screenshots.length
    ) {
      setViewerIndex(openIndexRequest.index);
    }
  }, [openIndexRequest, screenshots.length]);

  const [isGamepadActive] = useGamepadActiveState();
  const stepViewer = React.useCallback(
    (delta: number) => {
      setViewerIndex(prev => {
        if (prev === null || screenshots.length === 0) {
          return prev;
        }
        const next = Math.max(0, Math.min(screenshots.length - 1, prev + delta));
        if (next !== prev) {
          modalListRef.current?.scrollToIndex({index: next, animated: true});
        }
        return next;
      });
    },
    [screenshots.length],
  );

  const viewerHints = React.useMemo<GamepadHintItem[]>(
    () => [
      {button: 'DPAD', label: t('Navigate', {defaultValue: 'Navigate'})},
      {button: 'LB', label: t('Prev', {defaultValue: 'Prev'})},
      {button: 'RB', label: t('Next', {defaultValue: 'Next'})},
      {button: 'B', label: t('Close', {defaultValue: 'Close'})},
    ],
    [t],
  );

  React.useEffect(() => {
    if (viewerIndex === null) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setViewerIndex(null);
      return true;
    });
    return () => sub.remove();
  }, [viewerIndex]);

  useGamepadNavigation({
    enabled: viewerIndex !== null,
    priority: 25,
    onLeft: () => stepViewer(-1),
    onRight: () => stepViewer(1),
    onLB: () => stepViewer(-1),
    onRB: () => stepViewer(1),
    onSelect: () => {
      setViewerIndex(null);
    },
    onBack: () => {
      setViewerIndex(null);
    },
  });

  const theme = useTheme();
  const isLight = !theme.dark;
  const primaryColor = theme.colors.primary;
  const mutedColor = isLight ? '#4B5563' : '#A0A5AE';
  const titleColor = isLight ? '#111827' : '#F5F5F5';

  if (!screenshots || screenshots.length === 0) {
    return null;
  }

  const cardWidth = compact
    ? 176
    : isLandscape
    ? Math.min(240, Math.round(screenWidth * 0.23))
    : Math.min(264, Math.round(screenWidth * 0.68));
  const cardHeight = Math.round((cardWidth * 9) / 16);

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text
          style={[
            styles.sectionTitle,
            {color: titleColor},
            compact && styles.sectionTitleCompact,
          ]}>
          {t('Screenshots', {defaultValue: 'Screenshots'})}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setViewerIndex(0)}
          hitSlop={8}
          style={({pressed}) => [
            styles.seeAllBtn,
            pressed && styles.seeAllPressed,
          ]}>
          <Text style={[styles.seeAllText, {color: mutedColor}]}>
            {t('See all', {defaultValue: 'Lihat semua'})}
          </Text>
          <Icon source="chevron-right" size={16} color={mutedColor} />
        </Pressable>
      </View>

      <FlatList
        ref={thumbListRef}
        horizontal
        data={screenshots}
        keyExtractor={(url, idx) => `${idx}_${url}`}
        getItemLayout={(_, index) => ({
          length: cardWidth + 10,
          offset: (cardWidth + 10) * index,
          index,
        })}
        onScrollToIndexFailed={() => {}}
        showsHorizontalScrollIndicator={false}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        windowSize={3}
        removeClippedSubviews={false}
        contentContainerStyle={styles.listContent}
        renderItem={({item, index}) => (
          <Pressable
            accessibilityRole="imagebutton"
            accessibilityLabel={`${t('Screenshots', {
              defaultValue: 'Screenshots',
            })} ${index + 1}`}
            onPress={() => setViewerIndex(index)}
            style={({pressed, focused}: any) => [
              styles.thumbWrap,
              {width: cardWidth, height: cardHeight},
              (focused || focusedIndex === index) && [
                styles.thumbFocused,
                {borderColor: primaryColor},
              ],
              pressed && styles.thumbPressed,
            ]}>
            <Image
              source={{
                uri: withStoreImageWidth(item, 480, 75) || item,
                cache: 'force-cache',
              }}
              resizeMode="cover"
              resizeMethod={Platform.OS === 'android' ? 'resize' : 'auto'}
              fadeDuration={0}
              style={styles.thumbImage}
            />
          </Pressable>
        )}
      />

      {viewerIndex !== null && (
        <Portal>
          <View
            style={[
              styles.modalBackdrop,
              {
                paddingTop: insets.top + 12,
                paddingBottom: insets.bottom + 12,
                paddingLeft: insets.left + 12,
                paddingRight: insets.right + 12,
              },
            ]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalCounter}>
                {`${viewerIndex + 1} / ${screenshots.length}`}
              </Text>
              <Pressable
                focusable={true}
                accessibilityRole="button"
                accessibilityLabel={t('Close')}
                onPress={() => setViewerIndex(null)}
                style={({pressed, focused}: any) => [
                  styles.modalCloseBtn,
                  focused && {borderColor: primaryColor, borderWidth: 2},
                  pressed && styles.seeAllPressed,
                ]}>
                <Icon source="close" size={20} color="#F5F5F5" />
              </Pressable>
            </View>

            <FlatList
              ref={modalListRef}
              horizontal
              pagingEnabled
              initialScrollIndex={viewerIndex}
              getItemLayout={(_, index) => ({
                length: screenWidth - insets.left - insets.right - 24,
                offset: (screenWidth - insets.left - insets.right - 24) * index,
                index,
              })}
              onScrollToIndexFailed={() => {}}
              data={screenshots}
              keyExtractor={(url, idx) => `full_${idx}_${url}`}
              showsHorizontalScrollIndicator={false}
              initialNumToRender={1}
              maxToRenderPerBatch={2}
              windowSize={3}
              removeClippedSubviews={Platform.OS === 'android'}
              onMomentumScrollEnd={e => {
                const pageW = Math.max(
                  1,
                  screenWidth - insets.left - insets.right - 24,
                );
                const nextIdx = Math.round(
                  e.nativeEvent.contentOffset.x / pageW,
                );
                setViewerIndex(
                  Math.max(0, Math.min(screenshots.length - 1, nextIdx)),
                );
              }}
              renderItem={({item}) => (
                <View
                  style={{
                    width: screenWidth - insets.left - insets.right - 24,
                    height: screenHeight - insets.top - insets.bottom - 88,
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}>
                  <View style={styles.fullImageFrame}>
                    <Image
                      source={{uri: item, cache: 'force-cache'}}
                      resizeMode="contain"
                      resizeMethod={Platform.OS === 'android' ? 'resize' : 'auto'}
                      fadeDuration={0}
                      style={styles.fullImage}
                    />
                  </View>
                </View>
              )}
            />

            <GamepadFooterHints
              visible={isGamepadActive || Platform.isTV}
              hints={viewerHints}
              forceDark={true}
            />
          </View>
        </Portal>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  section: {
    marginTop: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    color: '#F5F5F5',
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  sectionTitleCompact: {
    fontSize: 15,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  seeAllPressed: {
    opacity: 0.72,
  },
  seeAllText: {
    color: '#A0A5AE',
    fontSize: 13,
    fontWeight: '500',
  },
  listContent: {
    gap: 10,
  },
  thumbWrap: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#1D232C',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  thumbFocused: {
    borderColor: '#FFFFFF',
    borderWidth: 2,
  },
  thumbPressed: {
    opacity: 0.88,
    transform: [{scale: 0.98}],
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 8, 12, 0.98)',
    zIndex: 9999,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalCounter: {
    color: '#A0A5AE',
    fontSize: 13,
    fontWeight: '600',
  },
  modalCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1D232C',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullImageFrame: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
});

export default React.memo(ScreenshotGallery);
