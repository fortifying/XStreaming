import React from 'react';
import {
  StyleSheet,
  View,
  Animated,
  FlatList,
  ActivityIndicator,
  Platform,
  Pressable,
  useWindowDimensions,
  StatusBar,
  Image,
  ToastAndroid,
  ScrollView,
  NativeModules,
  BackHandler,
  AppState,
  TextInput,
  Keyboard,
  InteractionManager,
} from 'react-native';
import {
  Text,
  Portal,
  Modal,
  Card,
  Icon,
  Button,
  useTheme,
} from 'react-native-paper';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import {
  useGamepadNavigation,
  useGamepadActiveState,
  useGamepadConnectedState,
} from '../utils/useGamepadNavigation';

import Spinner from '../components/Spinner';
import XStreamingGameCard from '../components/XStreamingGameCard';
import XboxLogo from '../components/XboxLogo';
import Empty from '../components/Empty';
import SessionReportModal from '../components/SessionReportModal';
import CloudPlaytimeModal from '../components/CloudPlaytimeModal';
import {
  CLOUD_PALETTE,
  computeCloudLayout,
} from '../components/CloudHome/layoutMetrics';
import {
  CloudBottomNav,
  CloudNavKey,
  CloudSidebar,
} from '../components/CloudHome/CloudNavShell';
import CloudHeroBanner from '../components/CloudHome/CloudHeroBanner';
import GamepadFooterHints, {
  GamepadHintItem,
} from '../components/GamepadFooterHints';
import XcloudApi from '../xCloud';
import WebApi from '../web';
import StreamingToken from '../tokens/streamingtoken';
import { debugFactory } from '../utils/debug';
import {
  SIGL_GAME_PASS,
  SIGL_RECENTLY_ADDED,
  SIGL_UBISOFT_CLASSICS,
  SIGL_STREAM_YOUR_OWN,
  SIGL_LEAVING_SOON,
  SIGL_STREAM_FREE_WITH_ADS,
  isGamePassSubscriptionTitle,
  isUbisoftTitle,
  isFreeWithAdsTitle,
  isNativeTouchTitle,
  fetchSiglTitles,
  getRegionDisplayInfo,
  detectAccountTier,
  detectTokenTier,
  getCachedAccountTier,
  saveCachedAccountTier,
  buildTitleLookupMap,
  resolveXboxGamertag,
  getServerCloudPlaytimeSnapshot,
  formatRemainingPlaytimeShort,
  normalizeCloudTier,
  compareTitleStrings,
  ServerCloudPlaytimeSnapshot,
} from '../utils/xcloud';
import { fetchRealCloudPlaytime } from '../xCloud/cloudPlaytime';
import {
  getXcloudData,
  saveStarTitles,
  saveXcloudData,
  isxCloudDataValid,
} from '../store/xcloudStore';
import { getSettings, saveSettings } from '../store/settingStore';
import { enableSystemRotationSuggestions } from '../utils/orientation';
import { getStreamToken, isStreamTokenValid } from '../store/streamTokenStore';
import { getWebToken, isWebTokenValid } from '../store/webTokenStore';
import { storage } from '../store/mmkv';
import { syncRegionSettings } from '../utils/regionSync';

const { UsbRumbleManager, FullScreenManager } = NativeModules;
const log = debugFactory('CloudScreen');

// Region selection modal component
interface RegionSelectModalProps {
  visible: boolean;
  onDismiss: () => void;
  availableRegions: any[];
  currentRegionName: string;
  onSelectRegion: (name: string) => void;
  screenHeight: number;
  t: (key: string) => string;
  isGamepadActive?: boolean;
}

const RegionSelectModal: React.FC<RegionSelectModalProps> = ({
  visible,
  onDismiss,
  currentRegionName,
  availableRegions,
  onSelectRegion,
  screenHeight,
  t,
  isGamepadActive = false,
}) => {
  const theme = useTheme();
  const isLight = !theme.dark;
  const primary = theme.colors.primary;
  const { width: winW, height: winH } = useWindowDimensions();
  const isLandscape = winW > winH;
  const scrollViewRef = React.useRef<ScrollView>(null);
  const [modalFocusedIndex, setModalFocusedIndex] = React.useState<number>(0);

  // Sync focused index to current region when opened
  React.useEffect(() => {
    if (visible && availableRegions.length > 0) {
      const idx = availableRegions.findIndex(
        r =>
          r.name === currentRegionName || (!currentRegionName && r.isDefault),
      );
      const targetIdx = idx >= 0 ? idx : 0;
      setModalFocusedIndex(targetIdx);
      setTimeout(() => {
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, targetIdx * 56 - 56),
          animated: true,
        });
      }, 100);
    }
  }, [visible, currentRegionName, availableRegions]);

  useGamepadNavigation({
    enabled: visible,
    priority: 10,
    onUp: () => {
      setModalFocusedIndex(prev => {
        const next = Math.max(0, prev - 1);
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, next * 56 - 56),
          animated: true,
        });
        return next;
      });
    },
    onDown: () => {
      setModalFocusedIndex(prev => {
        const next = Math.min(availableRegions.length - 1, prev + 1);
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, next * 56 - 56),
          animated: true,
        });
        return next;
      });
    },
    onSelect: () => {
      const selected = availableRegions[modalFocusedIndex];
      if (selected) {
        onSelectRegion(selected.name);
      }
    },
    onBack: () => {
      onDismiss();
    },
  });

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        contentContainerStyle={[
          styles.dialogContainer,
          isLandscape && styles.dialogContainerLandscape,
          { maxHeight: (screenHeight || winH) * (isLandscape ? 0.9 : 0.76) },
        ]}>
        <Card style={[styles.modalCard, isLight && styles.modalCardLight]}>
          <Card.Title
            title={t('Select Cloud Server')}
            titleStyle={[styles.modalTitle, isLight && styles.modalTitleLight]}
            left={props => (
              <Icon {...props} source="earth" color={primary} size={24} />
            )}
          />
          <ScrollView
            ref={scrollViewRef}
            style={{
              maxHeight: (screenHeight || winH) * (isLandscape ? 0.68 : 0.58),
            }}
            contentContainerStyle={styles.modalScrollContent}
            showsVerticalScrollIndicator={true}
            nestedScrollEnabled={true}>
            {availableRegions.map((reg, idx) => {
              const info = getRegionDisplayInfo(reg.name);
              const isSelected =
                currentRegionName === reg.name ||
                (!currentRegionName && reg.isDefault);
              const isFocused = isGamepadActive && modalFocusedIndex === idx;
              return (
                <Pressable
                  key={reg.name}
                  focusable={true}
                  onPress={() => onSelectRegion(reg.name)}
                  style={({ pressed, focused }: any) => [
                    styles.regionModalOption,
                    isLight && styles.regionModalOptionLight,
                    isSelected && [
                      styles.modalOptionActive,
                      { backgroundColor: primary + '1A' },
                    ],
                    (isFocused || focused) && [
                      styles.modalOptionFocused,
                      { borderColor: isLight ? primary : '#FFFFFF' },
                    ],
                    pressed && styles.modalOptionPressed,
                  ]}>
                  <View style={styles.regionOptionLeft}>
                    <Text style={styles.modalRegionFlag}>{info.flag}</Text>
                    <View style={styles.modalRegionInfo}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.modalOptionTitle,
                          isLight && styles.modalOptionTitleLight,
                          isSelected && { color: primary, fontWeight: '700' },
                        ]}>
                        {info.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.modalRegionCode,
                          isLight && styles.modalRegionCodeLight,
                        ]}>
                        {reg.name}
                      </Text>
                    </View>
                  </View>
                  {isSelected && (
                    <Icon source="check" size={20} color={primary} />
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </Card>
      </Modal>
    </Portal>
  );
};

// Sort options modal component
interface SortOptionModalProps {
  visible: boolean;
  onDismiss: () => void;
  sortBy: string;
  onSelectSort: (key: any) => void;
  t: (key: string) => string;
  isGamepadActive?: boolean;
}

const SortOptionModal: React.FC<SortOptionModalProps> = ({
  visible,
  onDismiss,
  sortBy,
  onSelectSort,
  t,
  isGamepadActive = false,
}) => {
  const theme = useTheme();
  const isLight = !theme.dark;
  const primary = theme.colors.primary;
  const { width: winW, height: winH } = useWindowDimensions();
  const isLandscape = winW > winH;

  const options = React.useMemo(
    () => [
      { key: 'relevance', label: t('Relevance') },
      { key: 'az', label: 'A - Z' },
      { key: 'za', label: 'Z - A' },
      { key: 'newest', label: t('Newest') },
    ],
    [t],
  );

  const [modalFocusedIndex, setModalFocusedIndex] = React.useState<number>(0);

  React.useEffect(() => {
    if (visible) {
      const idx = options.findIndex(o => o.key === sortBy);
      setModalFocusedIndex(idx >= 0 ? idx : 0);
    }
  }, [visible, sortBy, options]);

  useGamepadNavigation({
    enabled: visible,
    priority: 10,
    onUp: () => {
      setModalFocusedIndex(prev => Math.max(0, prev - 1));
    },
    onDown: () => {
      setModalFocusedIndex(prev => Math.min(options.length - 1, prev + 1));
    },
    onSelect: () => {
      const selected = options[modalFocusedIndex];
      if (selected) {
        onSelectSort(selected.key);
      }
    },
    onBack: () => {
      onDismiss();
    },
  });

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        contentContainerStyle={[
          styles.dialogContainer,
          isLandscape && styles.dialogContainerLandscape,
        ]}>
        <Card style={[styles.modalCard, isLight && styles.modalCardLight]}>
          <Card.Title
            title={t('Sort: Relevance')}
            titleStyle={[styles.modalTitle, isLight && styles.modalTitleLight]}
            left={props => (
              <Icon
                {...props}
                source="sort-variant"
                color={primary}
                size={24}
              />
            )}
          />
          <Card.Content>
            {options.map((opt, idx) => {
              const isFocused = isGamepadActive && modalFocusedIndex === idx;
              return (
                <Pressable
                  key={opt.key}
                  focusable={true}
                  onPress={() => onSelectSort(opt.key)}
                  style={({ pressed, focused }: any) => [
                    styles.modalOption,
                    sortBy === opt.key && [
                      styles.modalOptionActive,
                      { backgroundColor: primary + '1A' },
                    ],
                    (isFocused || focused) && [
                      styles.modalOptionFocused,
                      { borderColor: isLight ? primary : '#FFFFFF' },
                    ],
                    pressed && styles.modalOptionPressed,
                  ]}>
                  <Text
                    style={[
                      styles.modalOptionText,
                      isLight && styles.modalOptionTextLight,
                      sortBy === opt.key && { color: primary, fontWeight: '700' },
                    ]}>
                    {opt.label}
                  </Text>
                  {sortBy === opt.key && (
                    <Icon source="check" size={18} color={primary} />
                  )}
                </Pressable>
              );
            })}
          </Card.Content>
        </Card>
      </Modal>
    </Portal>
  );
};

// Filter options modal component
interface FilterOptionModalProps {
  visible: boolean;
  onDismiss: () => void;
  filterCategory: string;
  showFreeWithAds?: boolean;
  hideUbisoft?: boolean;
  onSelectFilter: (key: any) => void;
  t: (key: string) => string;
  isGamepadActive?: boolean;
}

const FilterOptionModal: React.FC<FilterOptionModalProps> = ({
  visible,
  onDismiss,
  filterCategory,
  showFreeWithAds = false,
  hideUbisoft = false,
  onSelectFilter,
  t,
  isGamepadActive = false,
}) => {
  const theme = useTheme();
  const isLight = !theme.dark;
  const primary = theme.colors.primary;
  const { width: winW, height: winH } = useWindowDimensions();
  const isLandscape = winW > winH;

  const filterOptions = React.useMemo(() => {
    const opts = [
      { key: 'all', label: t('All') },
      { key: 'favorites', label: t('Stars') },
    ];
    if (showFreeWithAds) {
      opts.push({ key: 'free_ads', label: t('Stream for free with ads') });
    }
    opts.push(
      { key: 'touch', label: t('Play with touch') },
      { key: 'play_gamepass', label: t('Play with Game Pass') },
      { key: 'new', label: t('Recently Added') },
    );
    if (!hideUbisoft) {
      opts.push({ key: 'ubisoft', label: t('Ubisoft+ Classic') });
    }
    opts.push(
      { key: 'own', label: t('Stream your own game') },
      { key: 'leaving', label: t('Leaving soon') },
      { key: 'recent', label: t('Recently') },
    );
    return opts;
  }, [t, showFreeWithAds, hideUbisoft]);

  const [modalFocusedIndex, setModalFocusedIndex] = React.useState<number>(0);
  const scrollViewRef = React.useRef<ScrollView>(null);

  React.useEffect(() => {
    if (visible) {
      const idx = filterOptions.findIndex(o => o.key === filterCategory);
      setModalFocusedIndex(idx >= 0 ? idx : 0);
    }
  }, [visible, filterCategory, filterOptions]);

  React.useEffect(() => {
    if (!visible) return;
    scrollViewRef.current?.scrollTo({
      y: Math.max(0, modalFocusedIndex * 46 - 46),
      animated: true,
    });
  }, [visible, modalFocusedIndex]);

  useGamepadNavigation({
    enabled: visible,
    priority: 10,
    onUp: () => {
      setModalFocusedIndex(prev => Math.max(0, prev - 1));
    },
    onDown: () => {
      setModalFocusedIndex(prev =>
        Math.min(filterOptions.length - 1, prev + 1),
      );
    },
    onSelect: () => {
      const selected = filterOptions[modalFocusedIndex];
      if (selected) {
        onSelectFilter(selected.key);
      }
    },
    onBack: () => {
      onDismiss();
    },
  });

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        contentContainerStyle={[
          styles.dialogContainer,
          isLandscape && styles.dialogContainerLandscape,
          { maxHeight: winH * (isLandscape ? 0.9 : 0.8) },
        ]}>
        <Card style={[styles.modalCard, isLight && styles.modalCardLight]}>
          <Card.Title
            title={t('Filters')}
            titleStyle={[styles.modalTitle, isLight && styles.modalTitleLight]}
            left={props => (
              <Icon
                {...props}
                source="filter-variant"
                color={primary}
                size={24}
              />
            )}
          />
          <Card.Content>
            <ScrollView
              ref={scrollViewRef}
              style={{maxHeight: winH * (isLandscape ? 0.62 : 0.55)}}
              contentContainerStyle={styles.filterModalScrollContent}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}>
              {filterOptions.map((opt, idx) => {
                const isFocused = isGamepadActive && modalFocusedIndex === idx;
                return (
                  <Pressable
                    key={opt.key}
                    focusable={true}
                    onPress={() => onSelectFilter(opt.key)}
                    style={({pressed, focused}: any) => [
                      styles.modalOption,
                      filterCategory === opt.key && [
                        styles.modalOptionActive,
                        {backgroundColor: primary + '1A'},
                      ],
                      (isFocused || focused) && [
                        styles.modalOptionFocused,
                        {borderColor: isLight ? primary : '#FFFFFF'},
                      ],
                      pressed && styles.modalOptionPressed,
                    ]}>
                    <Text
                      style={[
                        styles.modalOptionText,
                        isLight && styles.modalOptionTextLight,
                        filterCategory === opt.key && {
                          color: primary,
                          fontWeight: '700',
                        },
                      ]}>
                      {opt.label}
                    </Text>
                    {filterCategory === opt.key && (
                      <Icon source="check" size={18} color={primary} />
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Card.Content>
        </Card>
      </Modal>
    </Portal>
  );
};

// USB connection warning modal component
interface UsbWarningModalProps {
  visible: boolean;
  onDismiss: () => void;
  onConfirm: () => void;
  t: (key: string) => string;
}

const UsbWarningModal: React.FC<UsbWarningModalProps> = ({
  visible,
  onDismiss,
  onConfirm,
  t,
}) => {
  const theme = useTheme();
  const isLight = !theme.dark;
  const primary = theme.colors.primary;
  const onPrimary = theme.colors.onPrimary || '#FFFFFF';
  const { width: winW, height: winH } = useWindowDimensions();
  const isLandscape = winW > winH;

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        contentContainerStyle={[
          styles.dialogContainer,
          isLandscape && styles.dialogContainerLandscape,
        ]}>
        <Card style={[styles.modalCard, isLight && styles.modalCardLight]}>
          <Card.Content>
            <Text
              style={[
                styles.usbWarningText,
                isLight && styles.usbWarningTextLight,
              ]}>
              {t(
                'It has been detected that you are using the wired connection mode with the Overwrite Android driver. If the USB connection is disconnected during the game, please exit the game and reconnect the controller; otherwise, the controller buttons will become unresponsive',
              )}
            </Text>
            <Button
              mode="contained"
              buttonColor={primary}
              textColor={onPrimary}
              onPress={onConfirm}>
              {t('Confirm')}
            </Button>
          </Card.Content>
        </Card>
      </Modal>
    </Portal>
  );
};

// Cloud gaming acceleration guide modal
interface TutorialModalProps {
  visible: boolean;
  onDismiss: () => void;
}

const TutorialModal: React.FC<TutorialModalProps> = ({ visible, onDismiss }) => {
  const theme = useTheme();
  const isLight = !theme.dark;
  const { width: winW, height: winH } = useWindowDimensions();
  const isLandscape = winW > winH;

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        contentContainerStyle={[
          styles.tutorialModalContainer,
          isLandscape && styles.tutorialModalContainerLandscape,
        ]}>
        <Card style={[styles.modalCard, isLight && styles.modalCardLight]}>
          <Card.Content>
            <Text
              variant="bodyMedium"
              style={[
                styles.tutorialLeadText,
                isLight && styles.tutorialLeadTextLight,
              ]}>
              如果你在中国大陆地区，因为云游戏服务器均在海外，云游戏延迟和丢包率高都是正常现象，
              如果你需要使用加速器提升云游戏质量，请按照以下操作顺序加速云游戏。
            </Text>
            <Text
              variant="bodyMedium"
              style={[
                styles.tutorialStepText,
                isLight && styles.tutorialStepTextLight,
              ]}>
              1. 打开XStreaming，设置 - 云游戏 -
              地区选择日本或韩国，选择后记得保存。
            </Text>
            <Text
              variant="bodyMedium"
              style={[
                styles.tutorialStepText,
                isLight && styles.tutorialStepTextLight,
              ]}>
              2.
              进入云游戏栏目，选择游戏直接开始，待连接成功显示游戏画面后，将XStreaming切到后台。
            </Text>
            <Text
              variant="bodyMedium"
              style={[
                styles.tutorialStepText,
                isLight && styles.tutorialStepTextLight,
              ]}>
              3. 打开加速器，选择加速『XStreaming』，等待加速成功后切回游戏。
            </Text>
          </Card.Content>
        </Card>
      </Modal>
    </Portal>
  );
};

interface CarouselSectionProps {
  title: string;
  subtitle?: string;
  data: any[];
  categoryKey: any;
  idPrefix: string;
  isSectionActive: boolean;
  focusedIndex: number;
  isGamepadActive: boolean;
  horizontalCardWidth: number;
  horizontalCardHeight: number;
  cardVariant?: 'poster' | 'landscape';
  gap?: number;
  isTvMode?: boolean;
  showAccentBar?: boolean;
  isLandscape: boolean;
  isLight: boolean;
  primary: string;
  onPress: (item: any) => void;
  onPlayPress: (item: any) => void;
  hidePlayButton?: boolean;
  onShowAll: (categoryKey: any) => void;
  sectionRefCallback: (ref: any) => void;
  onMomentumScrollEndCallback: (e: any) => void;
  onSectionLayout?: (sectionId: string, y: number, height: number) => void;
  t: (key: string) => string;
}

const CarouselSection = React.memo<CarouselSectionProps>(
  ({
    title,
    subtitle,
    data,
    categoryKey,
    idPrefix,
    isSectionActive,
    focusedIndex,
    isGamepadActive,
    hidePlayButton = false,
    horizontalCardWidth,
    horizontalCardHeight,
    cardVariant = 'poster',
    gap = 10,
    isTvMode = false,
    showAccentBar = false,
    isLandscape,
    isLight,
    primary,
    onPress,
    onPlayPress,
    onShowAll,
    sectionRefCallback,
    onMomentumScrollEndCallback,
    onSectionLayout,
    t,
  }) => {
    if (!data || data.length === 0) return null;
    const maxItems = isTvMode ? 10 : 12;
    const hasMoreThanMax = data.length > maxItems;
    const displayData = React.useMemo(
      () => (hasMoreThanMax ? data.slice(0, maxItems) : data),
      [data, hasMoreThanMax, maxItems],
    );

    const cardMarginStyle = React.useMemo(() => ({ marginRight: gap }), [gap]);

    const renderCard = React.useCallback(
      ({ item, index }: { item: any; index: number }) => (
        <XStreamingGameCard
          titleItem={item}
          width={horizontalCardWidth}
          height={horizontalCardHeight}
          variant={cardVariant}
          onPress={onPress}
          onPlayPress={onPlayPress}
          style={cardMarginStyle}
          hasTVPreferredFocus={false}
          isFocused={
            isGamepadActive && isSectionActive && focusedIndex === index
          }
          hidePlayButton={hidePlayButton}
        />
      ),
      [
        horizontalCardWidth,
        horizontalCardHeight,
        cardVariant,
        cardMarginStyle,
        onPress,
        onPlayPress,
        isGamepadActive,
        isSectionActive,
        focusedIndex,
        hidePlayButton,
      ],
    );

    const getItemLayout = React.useCallback(
      (_: any, index: number) => ({
        length: horizontalCardWidth + gap,
        offset: (horizontalCardWidth + gap) * index,
        index,
      }),
      [horizontalCardWidth, gap],
    );

    const keyExtractor = React.useCallback(
      (item: any, index: number) =>
        `${idPrefix}_${item.titleId || item.XCloudTitleId || index}`,
      [idPrefix],
    );

    const renderFooter = React.useCallback(() => {
      if (!hasMoreThanMax) return null;
      const isShowAllCardFocused =
        isGamepadActive &&
        isSectionActive &&
        focusedIndex === displayData.length;
      return (
        <Pressable
          focusable={true}
          onPress={() => onShowAll(categoryKey)}
          style={({ pressed, focused }: any) => [
            styles.showAllCard,
            isLight && styles.showAllCardLight,
            {
              width: horizontalCardWidth,
              height: horizontalCardHeight,
              borderColor: isShowAllCardFocused
                ? isLight
                  ? primary
                  : '#FFFFFF'
                : primary + '4D',
              borderWidth: isShowAllCardFocused ? 2.5 : 1,
            },
            (isShowAllCardFocused || focused) && [
              styles.showAllCardFocused,
              { borderColor: isLight ? primary : '#FFFFFF' },
            ],
            pressed && [
              styles.showAllCardPressed,
              { borderColor: primary, backgroundColor: primary + '1A' },
            ],
          ]}>
          <View
            style={[
              styles.showAllIconCircle,
              {
                backgroundColor: isShowAllCardFocused
                  ? primary
                  : primary + '1A',
              },
            ]}>
            <Icon
              source="arrow-right"
              size={24}
              color={isShowAllCardFocused ? '#FFFFFF' : primary}
            />
          </View>
          <Text
            style={[
              styles.showAllCardTitle,
              isLight && styles.showAllCardTitleLight,
              isShowAllCardFocused && {
                fontWeight: '700',
                color: isLight ? primary : '#FFFFFF',
              },
            ]}>
            {t('Show all')}
          </Text>
          <Text style={[styles.showAllCardSubtitle, { color: primary }]}>
            {`+${data.length - maxItems} ${t('available')}`}
          </Text>
        </Pressable>
      );
    }, [
      hasMoreThanMax,
      isGamepadActive,
      isSectionActive,
      focusedIndex,
      displayData.length,
      onShowAll,
      categoryKey,
      isLight,
      horizontalCardWidth,
      horizontalCardHeight,
      primary,
      t,
      data.length,
      maxItems,
    ]);

    return (
      <View
        onLayout={
          onSectionLayout
            ? e =>
                onSectionLayout(
                  idPrefix,
                  e.nativeEvent.layout.y,
                  e.nativeEvent.layout.height,
                )
            : undefined
        }
        style={[
          styles.carouselSection,
          isLandscape && styles.carouselSectionLandscape,
        ]}>
        <View
          style={[
            styles.sectionHeaderRow,
            isLandscape && styles.sectionHeaderRowLandscape,
          ]}>
          <View style={styles.sectionTitleCol}>
            <View style={styles.sectionTitleRowInner}>
              <Text
                style={[
                  styles.sectionTitle,
                  isLandscape && styles.sectionTitleLandscape,
                  isTvMode && styles.sectionTitleTv,
                  isLight && styles.sectionTitleLight,
                ]}
                numberOfLines={1}>
                {title}
              </Text>
            </View>
            {subtitle ? (
              <Text
                style={[
                  styles.sectionSubtitle,
                  isLight && styles.sectionSubtitleLight,
                ]}
                numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {hasMoreThanMax && (
            <Pressable
              focusable={true}
              onPress={() => onShowAll(categoryKey)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={({ pressed, focused }: any) => [
                styles.showAllHeaderButton,
                { backgroundColor: primary + '1A' },
                focused && styles.showAllHeaderButtonFocused,
                pressed && [
                  styles.showAllHeaderButtonPressed,
                  { backgroundColor: primary + '33' },
                ],
              ]}>
              <Text style={[styles.showAllHeaderText, { color: primary }]}>
                {t('Show all')}
              </Text>
              <Icon source="chevron-right" size={13} color={primary} />
            </Pressable>
          )}
        </View>

        <FlatList
          ref={sectionRefCallback}
          horizontal
          data={displayData}
          extraData={`${primary}_${isLight}_${isLandscape}_${isGamepadActive}_${hidePlayButton}_${isSectionActive ? focusedIndex : -1
            }`}
          keyExtractor={keyExtractor}
          showsHorizontalScrollIndicator={false}
          style={[
            styles.horizontalListWrap,
            isLandscape && styles.horizontalListWrapLandscape,
          ]}
          contentContainerStyle={[
            styles.horizontalListContent,
            isLandscape && styles.horizontalListContentLandscape,
          ]}
          getItemLayout={getItemLayout}
          onMomentumScrollEnd={onMomentumScrollEndCallback}
          initialNumToRender={isLandscape ? 4 : 3}
          maxToRenderPerBatch={2}
          updateCellsBatchingPeriod={40}
          windowSize={2}
          removeClippedSubviews={Platform.OS === 'android'}
          renderItem={renderCard}
          ListFooterComponent={renderFooter}
        />
      </View>
    );
  },
);

function CloudScreen({ navigation, route }: any) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const isLight = !theme.dark;
  const primary = theme.colors.primary;
  const onPrimary = theme.colors.onPrimary || '#FFFFFF';
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();

  const streamingTokens = useSelector((state: any) => state.streamingTokens);
  const webToken = useSelector((state: any) => state.webToken);
  const starTitles = useSelector((state: any) => state.stars || []);
  const profile = useSelector((state: any) => state.profile);

  const effectiveXCloudToken = React.useMemo(() => {
    if (streamingTokens?.xCloudToken) {
      return streamingTokens.xCloudToken;
    }
    const saved = getStreamToken();
    if (saved?.xCloudToken && isStreamTokenValid(saved.xCloudToken)) {
      return saved.xCloudToken.getOffering
        ? saved.xCloudToken
        : new StreamingToken(
          saved.xCloudToken.data,
          saved.xCloudToken.offering,
        );
    }
    return undefined;
  }, [streamingTokens?.xCloudToken]);

  const currentLanguage = i18n.language;

  const initialCache = React.useMemo(() => {
    const currentGtg = storage.getString('user.gamertag') || '';
    const cached = getXcloudData(currentGtg);
    return cached && isxCloudDataValid(cached) ? cached : null;
  }, []);

  // Catalog and loading states
  const [loading, setLoading] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [isLimited, setIsLimited] = React.useState(false);
  const [showTutorial, setShowTutorial] = React.useState(false);

  const [titles, setTitles] = React.useState<any[]>(
    () => initialCache?.titles || [],
  );
  const [titleMap, setTitleMap] = React.useState<Record<string, any>>(() => {
    if (initialCache?.titleMap) return initialCache.titleMap;
    if (initialCache?.titles?.length)
      return buildTitleLookupMap(initialCache.titles);
    return {};
  });
  const [newTitles, setNewTitles] = React.useState<any[]>(
    () => initialCache?.newTitles || [],
  );
  const [recentTitles, setRecentTitles] = React.useState<any[]>(
    () => initialCache?.recentTitles || [],
  );
  const [leavingSoonTitles, setLeavingSoonTitles] = React.useState<any[]>(
    () => initialCache?.leavingSoonTitles || [],
  );
  const [gamePassTitles, setGamePassTitles] = React.useState<any[]>(() => {
    if (initialCache?.playWithGamePassTitles) {
      return initialCache.playWithGamePassTitles.filter(
        isGamePassSubscriptionTitle,
      );
    }
    return [];
  });
  const [ubisoftTitlesData, setUbisoftTitlesData] = React.useState<any[]>(
    () => {
      if (initialCache?.ubisoftTitles) {
        return initialCache.ubisoftTitles.filter(isUbisoftTitle);
      }
      return [];
    },
  );
  const [streamYourOwnTitlesData, setStreamYourOwnTitlesData] = React.useState<
    any[]
  >(() => initialCache?.streamYourOwnTitles || []);
  const [freeWithAdsTitles, setFreeWithAdsTitles] = React.useState<any[]>(
    () => initialCache?.freeWithAdsTitles || [],
  );

  const [keyword, setKeyword] = React.useState('');
  const [currentPage, setCurrentPage] = React.useState(1);
  const [isSearchInputFocused, setIsSearchInputFocused] = React.useState(false);
  const searchInputRef = React.useRef<TextInput>(null);

  // User profile states
  const [fetchedGamertag, setFetchedGamertag] = React.useState<string>(() => {
    return storage.getString('user.gamertag') || '';
  });
  const [gamerpic, setGamerpic] = React.useState<string>(() => {
    return storage.getString('user.gamerpic') || '';
  });
  const [accountTier, setAccountTier] = React.useState<string>(() => {
    const activeToken = effectiveXCloudToken || streamingTokens?.xCloudToken;
    const directTier = detectTokenTier(activeToken);
    if (directTier) return directTier;

    const currentGtg = storage.getString('user.gamertag') || '';
    const cached = getCachedAccountTier(currentGtg);
    if (cached === 'Core') return 'Essential';
    if (cached === 'Standard') return 'Premium';
    if (cached === 'FREE' || cached === 'Free') return 'Free';
    if (
      cached === 'Ultimate' ||
      cached === 'Essential' ||
      cached === 'Premium'
    ) {
      return cached;
    }
    return 'Free';
  });

  // Server region state
  const [currentRegionName, setCurrentRegionName] = React.useState<string>(
    () => {
      const settings = getSettings();
      return settings.signaling_cloud_name || '';
    },
  );
  const [showRegionModal, setShowRegionModal] = React.useState(false);
  const [showPlaytimeModal, setShowPlaytimeModal] = React.useState(false);
  const [cloudPlaytimeSnapshot, setCloudPlaytimeSnapshot] =
    React.useState<ServerCloudPlaytimeSnapshot | null>(() =>
      getServerCloudPlaytimeSnapshot(),
    );
  const [cloudPlaytimeLoading, setCloudPlaytimeLoading] = React.useState(false);
  const [cloudPlaytimeError, setCloudPlaytimeError] = React.useState<
    string | null
  >(null);

  // Navigation and filter states
  const [sortBy, setSortBy] = React.useState<
    'relevance' | 'az' | 'za' | 'newest'
  >('relevance');
  const [filterCategory, setFilterCategory] = React.useState<
    | 'all'
    | 'favorites'
    | 'free_ads'
    | 'touch'
    | 'play_gamepass'
    | 'new'
    | 'ubisoft'
    | 'own'
    | 'leaving'
    | 'recent'
  >('all');
  const [showSortModal, setShowSortModal] = React.useState(false);
  const [showFilterModal, setShowFilterModal] = React.useState(false);
  const [showMoreModal, setShowMoreModal] = React.useState(false);
  const [moreFocusedIndex, setMoreFocusedIndex] = React.useState(0);
  const [heroIndex, setHeroIndex] = React.useState(0);
  const [heroPreviewItem, setHeroPreviewItem] = React.useState<any | null>(null);
  const heroPreviewTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  // USB controller state
  const [showUsbWarnModal, setShowUsbWarnModal] = React.useState(false);
  const [pendingLaunchTitle, setPendingLaunchTitle] = React.useState<any>(null);

  // Session report modal state
  const [sessionReport, setSessionReport] = React.useState<any>(null);

  React.useEffect(() => {
    if (route.params?.sessionReport) {
      const currentSettings = getSettings();
      const isShowReport =
        String(currentSettings.show_session_report) === 'true';
      if (isShowReport) {
        setSessionReport(route.params.sessionReport);
      }
    }
  }, [route.params?.sessionReport]);

  const handleDismissReport = React.useCallback(() => {
    setSessionReport(null);
    navigation.setParams({ sessionReport: undefined });
  }, [navigation]);

  const handleDoneReport = React.useCallback(
    (dontShowAgain: boolean) => {
      if (dontShowAgain) {
        const currentSettings = getSettings();
        saveSettings({ ...currentSettings, show_session_report: false });
      }
      setSessionReport(null);
      navigation.setParams({ sessionReport: undefined });
    },
    [navigation],
  );

  const flatListRef = React.useRef<any>(null);
  const currentScrollOffsetRef = React.useRef<number>(0);
  const listViewportHeightRef = React.useRef<number>(0);
  const sectionLayoutsRef = React.useRef<
    Record<string, { y: number; height: number }>
  >({});
  const gridTopRef = React.useRef<number | null>(null);
  const hasFetchedGamesRef = React.useRef(!!initialCache);

  // Orientation and responsive layout engine (portrait, mobile landscape, tablet, desktop, TV)
  const layout = React.useMemo(
    () =>
      computeCloudLayout(
        Math.round(screenWidth),
        Math.round(screenHeight),
        Platform.isTV,
        {
          top: insets.top,
          bottom: insets.bottom,
          left: insets.left,
          right: insets.right,
        },
        Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0,
      ),
    [
      screenWidth,
      screenHeight,
      insets.top,
      insets.bottom,
      insets.left,
      insets.right,
    ],
  );
  const isLandscape = layout.isLandscape;
  const isLargeScreen = layout.isTvMode || layout.isLandscape;
  const [showDeferredCarousels, setShowDeferredCarousels] =
    React.useState(true);
  const lastOrientationRef = React.useRef(isLandscape);

  React.useEffect(() => {
    if (lastOrientationRef.current === isLandscape) {
      return;
    }
    lastOrientationRef.current = isLandscape;
    // Defer off-screen carousels until orientation + immersive-mode transitions settle
    // so visible hero + top row render smoothly without a 40+ image decode burst.
    setShowDeferredCarousels(false);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const interactionTask = InteractionManager.runAfterInteractions(() => {
      timer = setTimeout(() => {
        setShowDeferredCarousels(true);
      }, 320);
    });
    return () => {
      interactionTask.cancel();
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [isLandscape]);

  const PADDING_H = layout.paddingH;
  const GAP = layout.gap;
  const numColumns = layout.numColumns;
  const cardWidth = layout.gridCardWidth;
  const cardHeight = layout.gridCardHeight;
  const horizontalCardWidth = layout.horizontalCardWidth;
  const horizontalCardHeight = layout.horizontalCardHeight;
  const pageSize = layout.numColumns * (layout.isLandscape ? 4 : 5);

  // Unique account identifier for caching and isolation
  const userKey = React.useMemo(() => {
    return (
      webToken?.data?.DisplayClaims?.xui?.[0]?.xid ||
      webToken?.data?.DisplayClaims?.xui?.[0]?.gtg ||
      profile?.Gamertag ||
      profile?.gamertag ||
      fetchedGamertag ||
      storage.getString('user.gamertag') ||
      ''
    );
  }, [webToken, profile, fetchedGamertag]);

  // Fast account switch & token offering sync to prevent stale tier display
  React.useEffect(() => {
    const activeToken = effectiveXCloudToken || streamingTokens?.xCloudToken;
    const directTier = detectTokenTier(activeToken);
    if (directTier) {
      setAccountTier(directTier);
      saveCachedAccountTier(directTier, userKey);
      return;
    }

    const gtgFallback = storage.getString('user.gamertag') || '';
    const cached =
      (userKey ? getCachedAccountTier(userKey) : '') ||
      (gtgFallback ? getCachedAccountTier(gtgFallback) : '') ||
      storage.getString('user.account_tier') ||
      '';
    if (cached) {
      setAccountTier(cached);
      if (userKey) {
        saveCachedAccountTier(cached, userKey);
      }
      return;
    }
    setAccountTier('Free');
  }, [effectiveXCloudToken, streamingTokens?.xCloudToken, userKey]);

  // Resolved user Gamertag
  const gamertag = React.useMemo(() => {
    return resolveXboxGamertag(
      fetchedGamertag,
      profile,
      webToken,
      streamingTokens,
    );
  }, [fetchedGamertag, profile, webToken, streamingTokens]);

  // Subscription tier label (Free, Essential, Premium, Ultimate)
  const displayTier = React.useMemo(() => {
    if (
      cloudPlaytimeSnapshot?.tier &&
      cloudPlaytimeSnapshot.tier !== 'Free'
    ) {
      return cloudPlaytimeSnapshot.tier;
    }
    const activeToken = effectiveXCloudToken || streamingTokens?.xCloudToken;
    const offering =
      activeToken?.getOffering?.() ||
      activeToken?.offering ||
      (activeToken?.getDefaultRegion?.()?.baseUri?.includes('xgpuwebf2p')
        ? 'xgpuwebf2p'
        : undefined) ||
      (activeToken?.data?.offeringSettings?.regions?.some?.((r: any) =>
        r.baseUri?.includes('xgpuwebf2p'),
      )
        ? 'xgpuwebf2p'
        : undefined) ||
      (activeToken?.data?.offeringSettings?.regions?.some?.((r: any) =>
        r.baseUri?.includes('xgpuweb'),
      )
        ? 'xgpuweb'
        : undefined);

    if (offering === 'xgpuwebf2p') return 'Free';
    if (accountTier === 'Core') return 'Essential';
    if (accountTier === 'Standard') return 'Premium';
    if (accountTier === 'FREE' || accountTier === 'Free') return 'Free';
    if (accountTier === 'Essential' || accountTier === 'Premium')
      return accountTier;
    if (accountTier === 'Ultimate') {
      return 'Ultimate';
    }
    return 'Free';
  }, [
    accountTier,
    cloudPlaytimeSnapshot?.tier,
    effectiveXCloudToken,
    streamingTokens?.xCloudToken,
  ]);

  const isFocused = useIsFocused();

  React.useEffect(() => {
    if (isFocused) {
      enableSystemRotationSuggestions();
    }
  }, [isFocused]);
  const [previewFeaturesEnabled, setPreviewFeaturesEnabled] =
    React.useState<boolean>(() => {
      const settings = getSettings();
      return Boolean(
        settings.preview_features ||
        storage.getBoolean('user.preview_features') ||
        storage.getBoolean('user.is_insider'),
      );
    });

  React.useEffect(() => {
    if (isFocused) {
      const settings = getSettings();
      const enabled = Boolean(
        settings.preview_features ||
        storage.getBoolean('user.preview_features') ||
        storage.getBoolean('user.is_insider'),
      );
      setPreviewFeaturesEnabled(enabled);
    }
  }, [isFocused]);

  const isFreeTier = React.useMemo(() => {
    return (
      displayTier === 'Free' || accountTier === 'Free' || accountTier === 'FREE'
    );
  }, [displayTier, accountTier]);

  // Stream free with ads is strictly relevant ONLY for Free tier accounts.
  // Tiers above Free (Ultimate, Premium, Essential) must never display this section,
  // even if previewFeaturesEnabled (Xbox Insider) is turned on.
  const showFreeWithAds = React.useMemo(() => {
    return isFreeTier;
  }, [isFreeTier]);

  // Auto-reset category filter if currently on free_ads but user is not on Free tier
  React.useEffect(() => {
    if (!showFreeWithAds && filterCategory === 'free_ads') {
      setFilterCategory('all');
    }
  }, [showFreeWithAds, filterCategory]);

  // Available server regions
  const availableRegions = React.useMemo(() => {
    const activeToken = effectiveXCloudToken || streamingTokens?.xCloudToken;
    const tokenRegions = activeToken?.getRegions?.() || [];
    if (tokenRegions.length > 0) {
      return tokenRegions;
    }
    return [
      { name: 'KoreaCentral', isDefault: true },
      { name: 'JapanEast', isDefault: false },
      { name: 'SoutheastAsia', isDefault: false },
      { name: 'AustraliaEast', isDefault: false },
      { name: 'WestUS2', isDefault: false },
      { name: 'EastUS', isDefault: false },
      { name: 'WestEurope', isDefault: false },
      { name: 'NorthEurope', isDefault: false },
      { name: 'BrazilSouth', isDefault: false },
    ];
  }, [effectiveXCloudToken, streamingTokens]);

  // Current server region info
  const currentRegionInfo = React.useMemo(() => {
    if (currentRegionName) {
      return getRegionDisplayInfo(currentRegionName);
    }
    const activeToken = effectiveXCloudToken || streamingTokens?.xCloudToken;
    const def = activeToken?.getDefaultRegion?.();
    if (def?.name) {
      return getRegionDisplayInfo(def.name);
    }
    return getRegionDisplayInfo('KoreaCentral');
  }, [currentRegionName, effectiveXCloudToken, streamingTokens]);

  // Game Pass channel titles
  const playWithGamePassTitles = React.useMemo(() => {
    if (gamePassTitles.length > 0) {
      return gamePassTitles.filter(isGamePassSubscriptionTitle);
    }
    if (titles.length === 0) return [];
    return titles.filter(isGamePassSubscriptionTitle).slice(0, 30);
  }, [gamePassTitles, titles]);

  // Ubisoft+ Classic channel titles
  const ubisoftTitles = React.useMemo(() => {
    if (ubisoftTitlesData.length > 0) {
      return ubisoftTitlesData.filter(isUbisoftTitle);
    }
    return titles.filter(isUbisoftTitle);
  }, [ubisoftTitlesData, titles]);

  // Free with ads channel titles (Fortnite, Once Human, Rainbow 6 Siege, Warzone, etc.)
  const freeWithAdsTitlesList = React.useMemo(() => {
    if (freeWithAdsTitles.length > 0) {
      return freeWithAdsTitles;
    }
    return titles.filter(isFreeWithAdsTitle);
  }, [freeWithAdsTitles, titles]);

  // Stream your own games channel titles
  const streamYourOwnTitles = React.useMemo(() => {
    if (streamYourOwnTitlesData.length > 0) {
      return streamYourOwnTitlesData;
    }
    const ownedKeywords = [
      'cyberpunk',
      'witcher',
      'hogwarts',
      "baldur's gate",
      'grand theft auto',
      'gta',
      'red dead',
      'nba 2k',
      'call of duty',
      'final fantasy',
      'dying light',
      'star wars outlaws',
      'avatar',
      'elden ring',
      'warhammer',
      'mortal kombat',
      'destiny',
    ];
    const found = titles.filter(item => {
      const title = (item.ProductTitle || '').toLowerCase();
      const details = item.details || {};
      return (
        details.isFreeInStore ||
        details.hasEntitlement ||
        ownedKeywords.some(kw => title.includes(kw))
      );
    });
    return found.length >= 4 ? found : titles.slice(8, 22);
  }, [streamYourOwnTitlesData, titles]);

  // Leaving soon channel titles
  const leavingSoonList = React.useMemo(() => {
    if (leavingSoonTitles.length > 0) return leavingSoonTitles;
    return titles.length > 15 ? titles.slice(titles.length - 12) : [];
  }, [leavingSoonTitles, titles]);

  const favoriteTitles = React.useMemo(() => {
    const favoriteIds = new Set(
      starTitles.map((id: string) => String(id).toUpperCase()),
    );
    return titles.filter(item =>
      [item.XCloudTitleId, item.titleId]
        .filter(Boolean)
        .some((id: string) => favoriteIds.has(String(id).toUpperCase())),
    );
  }, [starTitles, titles]);

  const touchTitles = React.useMemo(
    () => titles.filter(isNativeTouchTitle),
    [titles],
  );

  // Fetch user profile from WebApi
  const fetchUserProfile = async (token: any) => {
    if (!token || !isWebTokenValid(token)) return;
    try {
      const webApi = new WebApi(token);
      const res: any = await webApi.getUserProfile();
      if (res?.Gamertag) {
        setFetchedGamertag(res.Gamertag);
        storage.set('user.gamertag', res.Gamertag);
      }
      if (res?.GameDisplayPicRaw) {
        setGamerpic(res.GameDisplayPicRaw);
        storage.set('user.gamerpic', res.GameDisplayPicRaw);
      }
      dispatch({ type: 'SET_PROFILE', payload: res });
    } catch (err) {
      log.info('fetchUserProfile error:', err);
    }
  };

  // Fetch full cloud catalog and SIGL channels
  const fetchCatalog = async (silent = false) => {
    const activeToken = effectiveXCloudToken || streamingTokens.xCloudToken;
    if (!activeToken) return;
    if (!silent) setLoading(true);

    try {
      const baseUri = activeToken.getDefaultRegion().baseUri;
      const gsToken = activeToken.data.gsToken;
      const api = new XcloudApi(baseUri, gsToken, 'cloud');

      const titleRes: any = await api.getTitles();
      if (!titleRes?.results?.length) {
        const fallbackTier = detectAccountTier([], activeToken);
        setAccountTier(fallbackTier);
        saveCachedAccountTier(fallbackTier, userKey);
        if (!silent) setLoading(false);
        return;
      }

      // Immediately detect and apply account tier from titleRes results (< 1ms)
      // Do NOT block tier display on the long api.getGamePassProducts catalog fetch
      let tier = detectAccountTier(titleRes.results, activeToken);
      setAccountTier(tier);
      saveCachedAccountTier(tier, userKey);

      const rawTitles = await api.getGamePassProducts(titleRes.results);
      if (tier === 'Free' && rawTitles && rawTitles.length > 0) {
        const recheckTier = detectAccountTier(rawTitles, activeToken);
        if (recheckTier !== 'Free') {
          tier = recheckTier;
          setAccountTier(tier);
          saveCachedAccountTier(tier, userKey);
        }
      }
      setTitles(rawTitles);

      const lookupMap = buildTitleLookupMap(rawTitles);
      setTitleMap(lookupMap);

      // Concurrently fetch SIGL collections
      const [gpRes, newRes, ubiRes, ownRes, leaveRes, freeAdsRes, recentRes] =
        await Promise.allSettled([
          fetchSiglTitles(
            SIGL_GAME_PASS,
            lookupMap,
            isGamePassSubscriptionTitle,
          ),
          fetchSiglTitles(SIGL_RECENTLY_ADDED, lookupMap),
          fetchSiglTitles(SIGL_UBISOFT_CLASSICS, lookupMap, isUbisoftTitle),
          fetchSiglTitles(SIGL_STREAM_YOUR_OWN, lookupMap),
          fetchSiglTitles(SIGL_LEAVING_SOON, lookupMap),
          fetchSiglTitles(SIGL_STREAM_FREE_WITH_ADS, lookupMap),
          api.getRecentTitles(),
        ]);

      const gpList = (gpRes.status === 'fulfilled' ? gpRes.value : []).filter(
        isGamePassSubscriptionTitle,
      );
      const newList = newRes.status === 'fulfilled' ? newRes.value : [];
      const ubiList = (
        ubiRes.status === 'fulfilled' ? ubiRes.value : []
      ).filter(isUbisoftTitle);
      const ownList = ownRes.status === 'fulfilled' ? ownRes.value : [];
      const leaveList = leaveRes.status === 'fulfilled' ? leaveRes.value : [];
      const freeAdsList =
        freeAdsRes.status === 'fulfilled' ? freeAdsRes.value : [];
      const fallbackFreeAds = rawTitles.filter(isFreeWithAdsTitle);
      const effectiveFreeAds =
        freeAdsList.length > 0 ? freeAdsList : fallbackFreeAds;

      if (gpList.length > 0) setGamePassTitles(gpList);
      if (newList.length > 0) setNewTitles(newList);
      if (ubiList.length > 0) setUbisoftTitlesData(ubiList);
      if (ownList.length > 0) setStreamYourOwnTitlesData(ownList);
      if (leaveList.length > 0) setLeavingSoonTitles(leaveList);
      if (effectiveFreeAds.length > 0) setFreeWithAdsTitles(effectiveFreeAds);

      const recentList: any[] = [];
      const recentVal: any =
        recentRes.status === 'fulfilled' ? recentRes.value : null;
      if (recentVal?.results) {
        recentVal.results.forEach((item: any) => {
          const pid = item.details?.productId;
          if (pid && (lookupMap[pid] || lookupMap[pid.toUpperCase()])) {
            recentList.push(lookupMap[pid] || lookupMap[pid.toUpperCase()]);
          }
        });
        setRecentTitles(recentList);
      }

      // Update cache
      const cached = getXcloudData(userKey);
      saveXcloudData(
        {
          ...cached,
          titles: rawTitles,
          playWithGamePassTitles: gpList,
          newTitles: newList,
          ubisoftTitles: ubiList,
          streamYourOwnTitles: ownList,
          leavingSoonTitles: leaveList,
          freeWithAdsTitles: effectiveFreeAds,
          recentTitles: recentList,
        },
        userKey,
      );

      // Prefetch top images for instantaneous visual appearance
      const prefetchPool = [
        ...recentList.slice(0, 6),
        ...gpList.slice(0, 6),
        ...leaveList.slice(0, 6),
      ];
      prefetchPool.forEach((item: any) => {
        const raw =
          item?.Image_Poster?.URL ||
          item?.Image_Tile?.URL ||
          item?.details?.posterUrl;
        if (raw && typeof raw === 'string') {
          const full = raw.startsWith('http') ? raw : `https:${raw}`;
          try {
            Image.prefetch(full);
          } catch (ignored) { }
        }
      });
    } catch (err) {
      log.info('fetchCatalog error:', err);
    } finally {
      setLoading(false);
      hasFetchedGamesRef.current = true;
    }
  };

  React.useEffect(() => {
    if (typeof route.params?.keyword === 'string') {
      setKeyword(route.params.keyword);
    }
    const activeToken = effectiveXCloudToken || streamingTokens.xCloudToken;
    if (!activeToken) {
      setIsLimited(true);
    } else {
      setIsLimited(false);
    }

    const curWebToken = webToken?.data ? webToken : getWebToken();
    fetchUserProfile(curWebToken);

    if (!hasFetchedGamesRef.current) {
      const cacheData = getXcloudData(userKey);
      if (cacheData && isxCloudDataValid(cacheData)) {
        log.info('Get xcloud data from cache');
        const {
          titles: _titles,
          newTitles: _newTitles,
          starTitles: _starTitles,
          recentTitles: _recentTitles,
          playWithGamePassTitles: _gpTitles,
          ubisoftTitles: _ubiTitles,
          streamYourOwnTitles: _ownTitles,
          leavingSoonTitles: _leaveTitles,
          freeWithAdsTitles: _freeAdsTitles,
        } = cacheData;

        setTitles(_titles || []);
        setTitleMap(buildTitleLookupMap(_titles || []));
        if (_titles && _titles.length > 0) {
          const cachedTitlesTier = detectAccountTier(_titles, activeToken);
          if (cachedTitlesTier !== 'Free') {
            setAccountTier(cachedTitlesTier);
            saveCachedAccountTier(cachedTitlesTier, userKey);
          }
        }
        setNewTitles(_newTitles || []);
        setRecentTitles(_recentTitles || []);
        if (_gpTitles) {
          setGamePassTitles(_gpTitles.filter(isGamePassSubscriptionTitle));
        }
        if (_ubiTitles) {
          setUbisoftTitlesData(_ubiTitles.filter(isUbisoftTitle));
        }
        if (_ownTitles) {
          setStreamYourOwnTitlesData(_ownTitles);
        }
        if (_leaveTitles) {
          setLeavingSoonTitles(_leaveTitles);
        }
        if (_freeAdsTitles) {
          setFreeWithAdsTitles(_freeAdsTitles);
        }

        dispatch({ type: 'SET_STARS', payload: _starTitles || [] });
        fetchCatalog(true);
      } else {
        fetchCatalog();
      }
    } else if (titles.length > 0) {
      fetchCatalog(true);
    }
  }, [
    route.params?.keyword,
    effectiveXCloudToken,
    streamingTokens.xCloudToken,
    webToken,
    navigation,
    dispatch,
  ]);

  // AppState listener to re-validate or rehydrate cache when returning from another app
  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (nextAppState === 'active') {
        const cacheData = getXcloudData();
        if (cacheData && isxCloudDataValid(cacheData)) {
          if (titles.length === 0) {
            setTitles(cacheData.titles || []);
            setTitleMap(buildTitleLookupMap(cacheData.titles || []));
            if (cacheData.newTitles) setNewTitles(cacheData.newTitles);
            if (cacheData.recentTitles) setRecentTitles(cacheData.recentTitles);
            if (cacheData.playWithGamePassTitles) {
              setGamePassTitles(
                cacheData.playWithGamePassTitles.filter(
                  isGamePassSubscriptionTitle,
                ),
              );
            }
            if (cacheData.ubisoftTitles) {
              setUbisoftTitlesData(
                cacheData.ubisoftTitles.filter(isUbisoftTitle),
              );
            }
            if (cacheData.streamYourOwnTitles) {
              setStreamYourOwnTitlesData(cacheData.streamYourOwnTitles);
            }
            if (cacheData.leavingSoonTitles) {
              setLeavingSoonTitles(cacheData.leavingSoonTitles);
            }
            if (cacheData.freeWithAdsTitles) {
              setFreeWithAdsTitles(cacheData.freeWithAdsTitles);
            }
          }
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [titles.length]);

  const handleViewDetail = React.useCallback(
    (titleItem: any) => {
      navigation.navigate('TitleDetail', {
        titleItem,
        accountTier: displayTier,
        starTitles,
      });
    },
    [navigation, displayTier, starTitles],
  );

  const [portraitSearchOpen, setPortraitSearchOpen] = React.useState(false);

  const handleOpenSearch = React.useCallback(() => {
    if (!isLandscape) {
      setPortraitSearchOpen(true);
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
      return;
    }
    searchInputRef.current?.focus();
  }, [isLandscape]);

  const handleClosePortraitSearch = React.useCallback(() => {
    searchInputRef.current?.blur();
    setIsSearchInputFocused(false);
    Keyboard.dismiss();
    setKeyword('');
    setCurrentPage(1);
    setPortraitSearchOpen(false);
  }, []);

  const handleTogglePortraitSearch = React.useCallback(() => {
    if (portraitSearchOpen && keyword.length === 0) {
      handleClosePortraitSearch();
      return;
    }
    setPortraitSearchOpen(true);
    setFocusedSection('header');
    setFocusedHeaderItem('search');
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 60);
  }, [portraitSearchOpen, keyword.length, handleClosePortraitSearch]);

  const handleSearchChange = React.useCallback((text: string) => {
    setKeyword(text);
    setCurrentPage(1);
  }, []);

  const handleClearSearch = React.useCallback(() => {
    setKeyword('');
    setCurrentPage(1);
    navigation.setParams({ keyword: '' });
  }, [navigation]);

  const scrollToTop = () => {
    flatListRef.current?.scrollToOffset({ animated: true, offset: 0 });
  };

  // Toggle favorite / bookmark
  const handleToggleStar = (titleItem: any) => {
    if (!titleItem) return;
    const targetId = titleItem.XCloudTitleId || titleItem.titleId;
    if (!targetId) return;

    const newStarTitles = starTitles.includes(targetId)
      ? starTitles.filter((id: string) => id !== targetId)
      : [...starTitles, targetId];

    dispatch({ type: 'SET_STARS', payload: newStarTitles });
    saveStarTitles(newStarTitles);
  };

  // Select server region
  const handleSelectRegion = (regionName: string) => {
    const newSettings = syncRegionSettings(regionName, 'cloud');
    setCurrentRegionName(regionName);
    setShowRegionModal(false);
    if (Platform.OS === 'android') {
      const regionInfo = getRegionDisplayInfo(regionName);
      ToastAndroid.show(
        `${t('Saved')}: ${regionInfo.flag} ${regionInfo.name} (${newSettings.force_region_ip || 'Auto'
        })`,
        ToastAndroid.SHORT,
      );
    }
  };

  const executeLaunchStream = React.useCallback(
    (titleItem: any) => {
      const settings = getSettings();
      const titleId = titleItem.titleId || titleItem.XCloudTitleId;
      if (!titleId) return;

      const activeToken = effectiveXCloudToken || streamingTokens.xCloudToken;
      if (!activeToken) return;

      if (settings.render_engine === 'web' && FullScreenManager) {
        FullScreenManager.immersiveMode();
      }

      const isUsbMode = settings.bind_usb_device;
      const usbController = isUsbMode ? 1 : 0;
      const postUrl = `${activeToken.getDefaultRegion().baseUri
        }/v5/sessions/cloud/play`;

      const streamPage =
        settings.render_engine === 'web'
          ? 'Stream'
          : settings.render_engine === 'native'
            ? 'NativeStream'
            : 'NanoStream';

      const gameTitle =
        titleItem?.ProductTitle ||
        titleItem?.titleName ||
        titleItem?.Title ||
        'Xbox Cloud Gaming';

      navigation.navigate(streamPage, {
        sessionId: titleId,
        settings,
        streamType: 'cloud',
        postUrl,
        isUsbMode,
        usbController,
        gameTitle,
        titleItem,
        accountTier: displayTier || accountTier || 'Free',
      });
    },
    [navigation, effectiveXCloudToken, streamingTokens.xCloudToken, accountTier],
  );

  // Direct game launch handler
  const handleDirectPlay = React.useCallback(
    async (titleItem: any) => {
      if (!titleItem) return;
      const settings = getSettings();
      const hasValidUsbDevice = await UsbRumbleManager.getHasValidUsbDevice();
      const isUsbMode = settings.bind_usb_device && hasValidUsbDevice;

      if (isUsbMode) {
        setPendingLaunchTitle(titleItem);
        setShowUsbWarnModal(true);
      } else {
        executeLaunchStream(titleItem);
      }
    },
    [executeLaunchStream],
  );

  // Filter and sort titles
  const filteredTitles = React.useMemo(() => {
    let list: any[] = [];
    if (filterCategory === 'favorites') {
      list = favoriteTitles;
    } else if (filterCategory === 'free_ads') {
      list = freeWithAdsTitlesList;
    } else if (filterCategory === 'recent') {
      list = recentTitles;
    } else if (filterCategory === 'new') {
      list = newTitles;
    } else if (filterCategory === 'touch') {
      list = touchTitles;
    } else if (filterCategory === 'play_gamepass') {
      list = playWithGamePassTitles;
    } else if (filterCategory === 'ubisoft') {
      list = ubisoftTitles;
    } else if (filterCategory === 'own') {
      list = streamYourOwnTitles;
    } else if (filterCategory === 'leaving') {
      list = leavingSoonList;
    } else {
      list = titles;
    }

    if (keyword.length > 0) {
      const upperKeyword = keyword.toUpperCase();
      list = list.filter(item =>
        item.ProductTitle?.toUpperCase().includes(upperKeyword),
      );
    }

    if (sortBy === 'az') {
      list = [...list].sort((a, b) =>
        compareTitleStrings(a.ProductTitle || '', b.ProductTitle || ''),
      );
    } else if (sortBy === 'za') {
      list = [...list].sort((a, b) =>
        compareTitleStrings(b.ProductTitle || '', a.ProductTitle || ''),
      );
    } else if (sortBy === 'newest') {
      list = [...list].reverse();
    }

    return list;
  }, [
    titles,
    favoriteTitles,
    recentTitles,
    newTitles,
    playWithGamePassTitles,
    ubisoftTitles,
    streamYourOwnTitles,
    touchTitles,
    filterCategory,
    keyword,
    sortBy,
  ]);

  const totalPages = Math.ceil(filteredTitles.length / pageSize);
  const pagedTitles = React.useMemo(() => {
    const endIdx = currentPage * pageSize;
    return filteredTitles.slice(0, endIdx);
  }, [filteredTitles, currentPage, pageSize]);

  const loadMoreData = React.useCallback(() => {
    if (currentPage < totalPages) {
      setLoadingMore(true);
      setCurrentPage(prev => prev + 1);
      setTimeout(() => {
        setLoadingMore(false);
      }, 500);
    }
  }, [currentPage, totalPages]);

  const isItemStarred = React.useCallback(
    (item: any) => {
      const id = item.XCloudTitleId || item.titleId;
      return starTitles.includes(id);
    },
    [starTitles],
  );

  const isScreenFocused = useIsFocused();
  const displayTierRef = React.useRef(displayTier);
  displayTierRef.current = displayTier;

  const refreshLiveCloudPlaytime = React.useCallback(async () => {
    const activeToken = effectiveXCloudToken || streamingTokens?.xCloudToken;
    const market = activeToken?.getMarket?.() || activeToken?.data?.market || 'US';
    const offering = activeToken?.getOffering?.() || activeToken?.offering || 'xgpuweb';
    const quotaKey =
      userKey ||
      (gamertag && gamertag !== 'Xbox Gamer' ? gamertag : undefined);

    setCloudPlaytimeLoading(true);
    setCloudPlaytimeError(null);
    try {
      const liveSnapshot = await fetchRealCloudPlaytime({
        market,
        offering,
        userKey: quotaKey,
        fallbackTier: displayTierRef.current,
      });
      setCloudPlaytimeSnapshot(liveSnapshot);
      if (liveSnapshot.tier && liveSnapshot.tier !== 'Free') {
        setAccountTier(liveSnapshot.tier);
        saveCachedAccountTier(liveSnapshot.tier, quotaKey);
      }
    } catch (err: any) {
      const msg =
        err?.message || t('Unable to load live cloud playtime from Xbox.');
      setCloudPlaytimeError(msg);
      const cached = getServerCloudPlaytimeSnapshot(quotaKey);
      if (cached) {
        setCloudPlaytimeSnapshot(cached);
      }
    } finally {
      setCloudPlaytimeLoading(false);
    }
  }, [
    effectiveXCloudToken,
    gamertag,
    streamingTokens?.xCloudToken,
    t,
    userKey,
  ]);

  React.useEffect(() => {
    if (!isScreenFocused) {
      return;
    }
    const quotaKey =
      userKey ||
      (gamertag && gamertag !== 'Xbox Gamer' ? gamertag : undefined);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const interactionTask = InteractionManager.runAfterInteractions(() => {
      const cached = getServerCloudPlaytimeSnapshot(quotaKey);
      if (cached) {
        setCloudPlaytimeSnapshot(prev =>
          prev &&
          prev.status === cached.status &&
          prev.totalRemainingSeconds === cached.totalRemainingSeconds &&
          prev.tier === cached.tier
            ? prev
            : cached,
        );
      }
      timer = setTimeout(() => {
        refreshLiveCloudPlaytime();
      }, 400);
    });
    return () => {
      interactionTask.cancel();
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [isScreenFocused, gamertag, userKey, refreshLiveCloudPlaytime]);

  const tierBadgeMeta = React.useMemo(() => {
    const snap = cloudPlaytimeSnapshot;
    const isExhausted = snap?.status === 'exhausted';
    const isLow =
      snap?.status === 'remaining' &&
      snap.totalRemainingSeconds > 0 &&
      snap.totalRemainingSeconds <= 3600;
    const tint = isExhausted ? '#EF4444' : isLow ? '#F59E0B' : primary;

    let playtimeLabel: string | null = null;
    if (snap) {
      if (snap.status === 'unlimited') {
        playtimeLabel = t('Unlimited');
      } else if (snap.status === 'remaining') {
        playtimeLabel = `${formatRemainingPlaytimeShort(
          snap.totalRemainingSeconds,
        )} ${t('Remaining')}`;
      } else if (snap.status === 'exhausted') {
        playtimeLabel = `0m ${t('Remaining')}`;
      } else if (snap.status === 'ad_supported' && displayTier === 'Free') {
        const mins = Math.max(
          1,
          Math.round(snap.adSupportedRemainingSeconds / 60),
        );
        playtimeLabel = `${mins}m`;
      }
    }

    return { tint, tierLabel: displayTier, playtimeLabel };
  }, [cloudPlaytimeSnapshot, displayTier, primary, t]);
  const [isGamepadActive, setIsGamepadActive] = useGamepadActiveState();
  const isGamepadConnected = useGamepadConnectedState();
  const shouldHidePlayButton =
    Platform.isTV || !isLandscape || (isGamepadConnected && isGamepadActive);
  const sectionListRefs = React.useRef<Record<string, any>>({});
  const carouselScrollLeftMap = React.useRef<Record<string, number>>({});
  const lastCarouselFocusRef = React.useRef<{
    section: string;
    index: number;
    verticalOffset: number;
    scrollLeft: number;
    isShowAllCard: boolean;
  } | null>(null);
  const restoreScrollTimersRef = React.useRef<ReturnType<typeof setTimeout>[]>(
    [],
  );
  const clearRestoreScrollTimers = React.useCallback(() => {
    restoreScrollTimersRef.current.forEach(timer => clearTimeout(timer));
    restoreScrollTimersRef.current = [];
  }, []);
  const [focusedSection, setFocusedSection] = React.useState<string>('recent');
  const [focusedIndex, setFocusedIndex] = React.useState<number>(0);
  const [focusedHeroAction, setFocusedHeroAction] = React.useState<
    'play' | 'star'
  >('play');
  const [focusedPortraitControl, setFocusedPortraitControl] = React.useState<
    'sort' | 'filter'
  >('sort');
  const [focusedHeaderItem, setFocusedHeaderItem] = React.useState<
    'playtime' | 'search' | 'sort' | 'filter' | 'region' | 'settings' | 'back'
  >('search');

  // Available sections list for controller navigation
  const availableSections = React.useMemo(() => {
    const hasMoreGrid = currentPage < totalPages;
    if (filterCategory !== 'all' || keyword.length > 0) {
      return [{ id: 'grid', data: pagedTitles, hasMore: hasMoreGrid }];
    }
    const maxItems = layout.isTvMode ? 10 : 12;
    const list: {
      id: string;
      data: any[];
      hasMore: boolean;
      categoryKey?: any;
    }[] = [];
    if (recentTitles.length > 0) {
      list.push({
        id: 'recent',
        data: recentTitles.slice(0, maxItems),
        hasMore: recentTitles.length > maxItems,
        categoryKey: 'recent',
      });
    }
    if (showFreeWithAds && freeWithAdsTitlesList.length > 0) {
      list.push({
        id: 'free_ads',
        data: freeWithAdsTitlesList.slice(0, maxItems),
        hasMore: freeWithAdsTitlesList.length > maxItems,
        categoryKey: 'free_ads',
      });
    }
    if (playWithGamePassTitles.length > 0) {
      list.push({
        id: 'gp',
        data: playWithGamePassTitles.slice(0, maxItems),
        hasMore: playWithGamePassTitles.length > maxItems,
        categoryKey: 'play_gamepass',
      });
    }
    if (newTitles.length > 0) {
      list.push({
        id: 'new',
        data: newTitles.slice(0, maxItems),
        hasMore: newTitles.length > maxItems,
        categoryKey: 'new',
      });
    }
    if (!isFreeTier && ubisoftTitles.length > 0) {
      list.push({
        id: 'ubi',
        data: ubisoftTitles.slice(0, maxItems),
        hasMore: ubisoftTitles.length > maxItems,
        categoryKey: 'ubisoft',
      });
    }
    if (streamYourOwnTitles.length > 0) {
      list.push({
        id: 'own',
        data: streamYourOwnTitles.slice(0, maxItems),
        hasMore: streamYourOwnTitles.length > maxItems,
        categoryKey: 'own',
      });
    }
    if (leavingSoonList.length > 0) {
      list.push({
        id: 'leave',
        data: leavingSoonList.slice(0, maxItems),
        hasMore: leavingSoonList.length > maxItems,
        categoryKey: 'leaving',
      });
    }
    if (pagedTitles.length > 0) {
      list.push({ id: 'grid', data: pagedTitles, hasMore: hasMoreGrid });
    }
    return list;
  }, [
    filterCategory,
    keyword,
    recentTitles,
    showFreeWithAds,
    freeWithAdsTitlesList,
    playWithGamePassTitles,
    newTitles,
    isFreeTier,
    ubisoftTitles,
    streamYourOwnTitles,
    leavingSoonList,
    pagedTitles,
    currentPage,
    totalPages,
  ]);

  // Available header items depending on current view
  const headerItems = React.useMemo(() => {
    if (filterCategory !== 'all') {
      return ['playtime', 'back', 'search', 'sort', 'region'] as const;
    }
    return ['playtime', 'search', 'sort', 'filter', 'region'] as const;
  }, [filterCategory]);

  // Keep focus state valid when categories or lists change
  React.useEffect(() => {
    if (
      focusedSection === 'header' ||
      focusedSection === 'hero' ||
      focusedSection === 'controls'
    )
      return;
    if (availableSections.length > 0) {
      const currentExists = availableSections.some(
        s => s.id === focusedSection,
      );
      if (!currentExists) {
        setFocusedSection(availableSections[0].id);
        setFocusedIndex(0);
      }
    }
  }, [availableSections, focusedSection]);

  // Priority section for initial Android TV remote focus
  const preferredFocusSection = React.useMemo(() => {
    if (recentTitles.length > 0) return 'recent';
    if (showFreeWithAds && freeWithAdsTitlesList.length > 0) return 'free_ads';
    if (playWithGamePassTitles.length > 0) return 'gp';
    if (newTitles.length > 0) return 'new';
    if (!isFreeTier && ubisoftTitles.length > 0) return 'ubi';
    if (streamYourOwnTitles.length > 0) return 'own';
    if (leavingSoonList.length > 0) return 'leave';
    return 'grid';
  }, [
    recentTitles.length,
    showFreeWithAds,
    freeWithAdsTitlesList.length,
    playWithGamePassTitles.length,
    newTitles.length,
    isFreeTier,
    ubisoftTitles.length,
    streamYourOwnTitles.length,
    leavingSoonList.length,
  ]);

  const visibleCardsCount = layout.visibleCardsCount;
  const secHeight = layout.sectionHeight;

  const handleShowAll = React.useCallback(
    (categoryKey: any) => {
      clearRestoreScrollTimers();
      if (filterCategory === 'all') {
        const isTopOrHeader =
          focusedSection === 'header' ||
          focusedSection === 'hero' ||
          focusedSection === 'controls';
        const savedSection = focusedSection;
        const savedIndex = isTopOrHeader ? 0 : focusedIndex;
        const curSec = availableSections.find(s => s.id === savedSection);
        const isShowAllCard = !!(
          !isTopOrHeader &&
          curSec &&
          curSec.hasMore &&
          savedIndex === curSec.data.length
        );

        const verticalOffset = isTopOrHeader
          ? 0
          : Math.max(0, currentScrollOffsetRef.current || 0);
        const scrollLeft =
          !isTopOrHeader && savedSection !== 'grid'
            ? carouselScrollLeftMap.current[savedSection] || 0
            : 0;

        lastCarouselFocusRef.current = {
          section: savedSection,
          index: savedIndex,
          verticalOffset,
          scrollLeft,
          isShowAllCard,
        };
      }

      setFilterCategory(categoryKey);
      setCurrentPage(1);
      setFocusedSection('grid');
      setFocusedIndex(0);
      currentScrollOffsetRef.current = 0;
      flatListRef.current?.scrollToOffset?.({ offset: 0, animated: false });
      requestAnimationFrame(() => {
        flatListRef.current?.scrollToOffset?.({ offset: 0, animated: false });
      });
    },
    [
      availableSections,
      clearRestoreScrollTimers,
      filterCategory,
      focusedIndex,
      focusedSection,
    ],
  );

  const handleBackToHome = React.useCallback(() => {
    clearRestoreScrollTimers();
    const saved = lastCarouselFocusRef.current;
    lastCarouselFocusRef.current = null;

    setFilterCategory('all');
    setCurrentPage(1);

    if (saved && saved.section !== 'grid') {
      setFocusedSection(saved.section);
      setFocusedIndex(saved.index);

      const restoreScroll = () => {
        if (typeof saved.verticalOffset === 'number') {
          currentScrollOffsetRef.current = saved.verticalOffset;
          flatListRef.current?.scrollToOffset?.({
            offset: saved.verticalOffset,
            animated: false,
          });
        }

        const secRef = sectionListRefs.current[saved.section];
        if (secRef) {
          if (saved.isShowAllCard) {
            try {
              secRef.scrollToEnd?.({ animated: false });
            } catch (e) { }
          } else {
            const leftOffset =
              (saved.scrollLeft ||
                Math.max(0, saved.index - visibleCardsCount + 1)) *
              (horizontalCardWidth + GAP);
            carouselScrollLeftMap.current[saved.section] =
              saved.scrollLeft ||
              Math.max(0, saved.index - visibleCardsCount + 1);
            try {
              secRef.scrollToOffset?.({
                offset: leftOffset,
                animated: false,
              });
            } catch (e) { }
          }
        }
      };

      restoreScrollTimersRef.current = [
        setTimeout(restoreScroll, 40),
        setTimeout(restoreScroll, 160),
      ];
    } else {
      currentScrollOffsetRef.current = 0;
      flatListRef.current?.scrollToOffset?.({ offset: 0, animated: false });
      setFocusedSection(
        layout.showHero ? 'hero' : preferredFocusSection,
      );
      setFocusedIndex(0);
    }
  }, [
    clearRestoreScrollTimers,
    GAP,
    horizontalCardWidth,
    layout.showHero,
    preferredFocusSection,
    visibleCardsCount,
  ]);

  // Hardware and gesture back button handling for category view (only when Cloud is focused)
  React.useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      if (isSearchInputFocused) {
        searchInputRef.current?.blur();
        setIsSearchInputFocused(false);
      }
    });
    return () => sub.remove();
  }, [isSearchInputFocused]);

  React.useEffect(() => {
    if (!isScreenFocused) {
      return;
    }
    const onBackPress = () => {
      if (isSearchInputFocused) {
        searchInputRef.current?.blur();
        setIsSearchInputFocused(false);
        Keyboard.dismiss();
        return true;
      }
      if (keyword.length > 0) {
        handleClearSearch();
        return true;
      }
      if (filterCategory !== 'all') {
        handleBackToHome();
        return true;
      }
      return false;
    };

    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      onBackPress,
    );
    return () => backHandler.remove();
  }, [
    isScreenFocused,
    isSearchInputFocused,
    keyword,
    handleClearSearch,
    filterCategory,
    handleBackToHome,
  ]);

  const heroItems = React.useMemo(() => {
    const merged: any[] = [];
    const seen = new Set<string>();
    for (const src of [
      recentTitles,
      playWithGamePassTitles,
      newTitles,
      titles,
    ]) {
      for (const item of src) {
        const id = String(
          item?.productId || item?.XCloudTitleId || item?.titleId || '',
        );
        if (!id || seen.has(id)) continue;
        seen.add(id);
        merged.push(item);
        if (merged.length >= 4) return merged;
      }
    }
    return merged;
  }, [recentTitles, playWithGamePassTitles, newTitles, titles]);

  const isPortraitFullBleed =
    !isLandscape &&
    !layout.isTvMode &&
    layout.showHero &&
    heroItems.length > 0 &&
    filterCategory === 'all' &&
    keyword.length === 0 &&
    !portraitSearchOpen;

  const isLandscapeFullBleed =
    isLandscape &&
    !layout.isTvMode &&
    layout.showHero &&
    heroItems.length > 0 &&
    filterCategory === 'all' &&
    keyword.length === 0;

  const isAnyFullBleed = isPortraitFullBleed || isLandscapeFullBleed;

  const isHeroVisible =
    layout.showHero &&
    heroItems.length > 0 &&
    filterCategory === 'all' &&
    keyword.length === 0 &&
    !portraitSearchOpen;
  const heroOffset = isHeroVisible
    ? layout.heroHeight +
      (!isLandscape
        ? 56
        : (layout.isTvMode ? 20 : layout.isCompactHeight ? 10 : 14) - 6)
    : 0;

  // Keep the hero synced with the focused card in the top carousel row only
  React.useEffect(() => {
    if (heroPreviewTimerRef.current) {
      clearTimeout(heroPreviewTimerRef.current);
      heroPreviewTimerRef.current = null;
    }
    if (!isHeroVisible || !isGamepadActive || availableSections.length === 0) {
      return;
    }
    const topSection = availableSections[0];
    if (
      topSection.id !== 'grid' &&
      focusedSection === topSection.id &&
      focusedIndex >= 0 &&
      focusedIndex < topSection.data.length
    ) {
      const nextItem = topSection.data[focusedIndex];
      if (!nextItem) {
        return;
      }
      heroPreviewTimerRef.current = setTimeout(() => {
        setHeroPreviewItem(prev => {
          const prevId = String(
            prev?.productId || prev?.XCloudTitleId || prev?.titleId || '',
          );
          const nextId = String(
            nextItem?.productId ||
              nextItem?.XCloudTitleId ||
              nextItem?.titleId ||
              '',
          );
          return prevId === nextId ? prev : nextItem;
        });
      }, Platform.isTV ? 250 : 200);
    }
    return () => {
      if (heroPreviewTimerRef.current) {
        clearTimeout(heroPreviewTimerRef.current);
        heroPreviewTimerRef.current = null;
      }
    };
  }, [
    isHeroVisible,
    isGamepadActive,
    availableSections,
    focusedSection,
    focusedIndex,
  ]);

  const lastFocusedIndexBySectionRef = React.useRef<Record<string, number>>({});

  React.useEffect(() => {
    if (
      focusedSection !== 'header' &&
      focusedSection !== 'hero' &&
      focusedSection !== 'controls'
    ) {
      lastFocusedIndexBySectionRef.current[focusedSection] = focusedIndex;
    }
  }, [focusedSection, focusedIndex]);

  const restoreFocusToSection = (section: {
    id: string;
    data: any[];
    hasMore?: boolean;
  }) => {
    const maxIdx = Math.max(
      0,
      section.hasMore ? section.data.length : section.data.length - 1,
    );
    const savedIdx = lastFocusedIndexBySectionRef.current[section.id];
    const targetIdx =
      typeof savedIdx === 'number'
        ? Math.max(0, Math.min(savedIdx, maxIdx))
        : 0;
    setFocusedSection(section.id);
    setFocusedIndex(targetIdx);

    if (section.id !== 'grid') {
      const currentLeft = carouselScrollLeftMap.current[section.id] || 0;
      if (targetIdx < currentLeft) {
        carouselScrollLeftMap.current[section.id] = targetIdx;
        try {
          sectionListRefs.current[section.id]?.scrollToOffset?.({
            offset: targetIdx * (horizontalCardWidth + GAP),
            animated: true,
          });
        } catch (e) { }
      } else if (targetIdx >= currentLeft + visibleCardsCount) {
        const newLeft = Math.max(0, targetIdx - visibleCardsCount + 1);
        carouselScrollLeftMap.current[section.id] = newLeft;
        try {
          sectionListRefs.current[section.id]?.scrollToOffset?.({
            offset: newLeft * (horizontalCardWidth + GAP),
            animated: true,
          });
        } catch (e) { }
      }
    }
  };

  const navigateHeader = (direction: 'up' | 'down' | 'left' | 'right') => {
    if (isLandscape) {
      const curIdx = headerItems.indexOf(focusedHeaderItem as any);
      if (direction === 'left') {
        if (curIdx > 0) {
          setFocusedHeaderItem(headerItems[curIdx - 1]);
        }
      } else if (direction === 'right') {
        if (curIdx < headerItems.length - 1) {
          setFocusedHeaderItem(headerItems[curIdx + 1]);
        }
      } else if (direction === 'down') {
        if (isHeroVisible) {
          setFocusedSection('hero');
          setFocusedHeroAction('play');
          flatListRef.current?.scrollToOffset?.({ offset: 0, animated: true });
        } else if (availableSections.length > 0) {
          restoreFocusToSection(availableSections[0]);
        }
      }
      return;
    }

    // Portrait 2D navigation
    const hasPortraitSearchBar = portraitSearchOpen || keyword.length > 0;
    const isTopRow =
      focusedHeaderItem === 'playtime' ||
      focusedHeaderItem === 'region' ||
      focusedHeaderItem === 'settings';

    if (direction === 'left') {
      if (focusedHeaderItem === 'settings') setFocusedHeaderItem('region');
      else if (focusedHeaderItem === 'region') setFocusedHeaderItem('playtime');
      else if (focusedHeaderItem === 'filter') setFocusedHeaderItem('sort');
      else if (focusedHeaderItem === 'sort') {
        if (hasPortraitSearchBar) setFocusedHeaderItem('search');
        else if (filterCategory !== 'all') setFocusedHeaderItem('back');
      } else if (focusedHeaderItem === 'search' && hasPortraitSearchBar) {
        setFocusedHeaderItem('back');
      }
    } else if (direction === 'right') {
      if (focusedHeaderItem === 'playtime') setFocusedHeaderItem('region');
      else if (focusedHeaderItem === 'region') setFocusedHeaderItem('settings');
      else if (focusedHeaderItem === 'back') {
        setFocusedHeaderItem(hasPortraitSearchBar ? 'search' : 'sort');
      } else if (focusedHeaderItem === 'search') setFocusedHeaderItem('sort');
      else if (focusedHeaderItem === 'sort' && filterCategory === 'all' && hasPortraitSearchBar)
        setFocusedHeaderItem('filter');
    } else if (direction === 'up') {
      if (
        focusedHeaderItem === 'search' ||
        focusedHeaderItem === 'sort' ||
        focusedHeaderItem === 'filter' ||
        focusedHeaderItem === 'back'
      ) {
        setFocusedHeaderItem('playtime');
      }
    } else if (direction === 'down') {
      if (isTopRow) {
        if (isHeroVisible) {
          setFocusedSection('hero');
          setFocusedHeroAction('play');
          flatListRef.current?.scrollToOffset?.({ offset: 0, animated: true });
        } else if (hasPortraitSearchBar) {
          setFocusedHeaderItem('search');
        } else if (filterCategory !== 'all') {
          setFocusedHeaderItem('back');
        } else if (availableSections.length > 0) {
          restoreFocusToSection(availableSections[0]);
        }
      } else if (availableSections.length > 0) {
        restoreFocusToSection(availableSections[0]);
      }
    }
  };

  const handleSectionLayout = React.useCallback(
    (sectionId: string, y: number, height: number) => {
      sectionLayoutsRef.current[sectionId] = { y, height };
    },
    [],
  );

  const getSectionBounds = React.useCallback(
    (sectionId: string, fallbackIndex: number) => {
      const measured = sectionLayoutsRef.current[sectionId];
      if (measured && measured.height > 0) {
        return {
          top: measured.y,
          bottom: measured.y + measured.height,
        };
      }
      const top = heroOffset + fallbackIndex * secHeight;
      return { top, bottom: top + secHeight };
    },
    [heroOffset, secHeight],
  );

  // Reset measured section/grid coordinates whenever active catalog view changes
  React.useEffect(() => {
    sectionLayoutsRef.current = {};
    gridTopRef.current = null;
  }, [filterCategory, keyword, screenWidth, screenHeight]);

  const getGridTop = React.useCallback(
    (carouselsCount: number) => {
      if (carouselsCount === 0) {
        return 0;
      }
      if (gridTopRef.current !== null && gridTopRef.current > 0) {
        return gridTopRef.current;
      }
      return heroOffset + carouselsCount * secHeight;
    },
    [heroOffset, secHeight],
  );

  const ensureRangeVisible = React.useCallback(
    (topY: number, bottomY: number) => {
      const viewportH =
        listViewportHeightRef.current > 0
          ? listViewportHeightRef.current
          : isLandscape
            ? screenHeight - 56
            : screenHeight - (layout.bottomNavHeight + 145);
      const hintsReserve =
        isGamepadActive || Platform.isTV ? (isLandscape ? 52 : 112) : 0;
      const topMargin = isAnyFullBleed
        ? Math.max(layout.safeTop + (isLandscape ? 54 : 58), 64)
        : 12;
      const bottomMargin = 14 + hintsReserve;
      const visibleH = Math.max(80, viewportH - bottomMargin);
      const currentScrollY = currentScrollOffsetRef.current || 0;

      if (bottomY > currentScrollY + visibleH) {
        flatListRef.current?.scrollToOffset?.({
          offset: Math.max(0, bottomY - visibleH),
          animated: true,
        });
      } else if (topY < currentScrollY + topMargin) {
        flatListRef.current?.scrollToOffset?.({
          offset: Math.max(0, topY - topMargin),
          animated: true,
        });
      }
    },
    [
      isLandscape,
      isAnyFullBleed,
      layout.safeTop,
      screenHeight,
      layout.bottomNavHeight,
      isGamepadActive,
    ],
  );

  // Event-driven Gamepad & Remote Navigation Engine
  useGamepadNavigation({
    enabled:
      isScreenFocused &&
      !showFilterModal &&
      !showSortModal &&
      !showRegionModal &&
      !showPlaytimeModal &&
      !showTutorial &&
      !sessionReport,
    onRight: () => {
      if (focusedSection === 'header') {
        navigateHeader('right');
        return;
      }
      if (focusedSection === 'hero') {
        setFocusedHeroAction('star');
        return;
      }
      if (focusedSection === 'controls') {
        setFocusedPortraitControl('filter');
        return;
      }

      const curSec = availableSections.find(s => s.id === focusedSection);
      if (!curSec || !curSec.data.length) return;

      if (focusedSection === 'grid') {
        if (focusedIndex < curSec.data.length - 1) {
          const nextIdx = focusedIndex + 1;
          setFocusedIndex(nextIdx);
          const nextRow = Math.floor(nextIdx / numColumns);
          const currentRow = Math.floor(focusedIndex / numColumns);
          if (nextRow !== currentRow) {
            const carouselsCount = availableSections.filter(
              s => s.id !== 'grid',
            ).length;
            const rowTop =
              getGridTop(carouselsCount) + nextRow * (cardHeight + GAP);
            ensureRangeVisible(rowTop, rowTop + cardHeight + GAP);
          }
        }
      } else {
        // Horizontal carousel: max index is curSec.data.length if curSec.hasMore (the "Show all" card)
        const maxFocusIdx = curSec.hasMore
          ? curSec.data.length
          : curSec.data.length - 1;
        if (focusedIndex < maxFocusIdx) {
          const nextIdx = focusedIndex + 1;
          setFocusedIndex(nextIdx);

          if (nextIdx === curSec.data.length) {
            try {
              sectionListRefs.current[focusedSection]?.scrollToEnd?.({
                animated: true,
              });
            } catch (e) { }
          } else {
            const currentLeft =
              carouselScrollLeftMap.current[focusedSection] || 0;
            if (nextIdx >= currentLeft + visibleCardsCount) {
              const newLeft = nextIdx - visibleCardsCount + 1;
              carouselScrollLeftMap.current[focusedSection] = newLeft;
              try {
                sectionListRefs.current[focusedSection]?.scrollToOffset?.({
                  offset: newLeft * (horizontalCardWidth + 10),
                  animated: true,
                });
              } catch (e) { }
            }
          }
        }
      }
    },
    onLeft: () => {
      if (focusedSection === 'header') {
        navigateHeader('left');
        return;
      }
      if (focusedSection === 'hero') {
        setFocusedHeroAction('play');
        return;
      }
      if (focusedSection === 'controls') {
        setFocusedPortraitControl('sort');
        return;
      }

      if (focusedIndex > 0) {
        const prevIdx = focusedIndex - 1;
        setFocusedIndex(prevIdx);

        if (focusedSection === 'grid') {
          const prevRow = Math.floor(prevIdx / numColumns);
          const currentRow = Math.floor(focusedIndex / numColumns);
          if (prevRow !== currentRow) {
            const carouselsCount = availableSections.filter(
              s => s.id !== 'grid',
            ).length;
            const rowTop =
              getGridTop(carouselsCount) + prevRow * (cardHeight + GAP);
            ensureRangeVisible(rowTop, rowTop + cardHeight + GAP);
          }
        } else {
          const currentLeft =
            carouselScrollLeftMap.current[focusedSection] || 0;
          if (prevIdx < currentLeft) {
            const newLeft = prevIdx;
            carouselScrollLeftMap.current[focusedSection] = newLeft;
            try {
              sectionListRefs.current[focusedSection]?.scrollToOffset?.({
                offset: newLeft * (horizontalCardWidth + 10),
                animated: true,
              });
            } catch (e) { }
          }
        }
      }
    },
    onDown: () => {
      if (focusedSection === 'header') {
        navigateHeader('down');
        return;
      }
      if (focusedSection === 'hero') {
        if (!isLandscape && isPortraitFullBleed) {
          setFocusedSection('controls');
          setFocusedPortraitControl('sort');
          return;
        }
        if (availableSections.length > 0) {
          restoreFocusToSection(availableSections[0]);
          flatListRef.current?.scrollToOffset?.({
            offset: 0,
            animated: true,
          });
        }
        return;
      }
      if (focusedSection === 'controls') {
        if (availableSections.length > 0) {
          restoreFocusToSection(availableSections[0]);
          flatListRef.current?.scrollToOffset?.({
            offset: 0,
            animated: true,
          });
        }
        return;
      }

      clearRestoreScrollTimers();
      const curSecIdx = availableSections.findIndex(
        s => s.id === focusedSection,
      );
      if (curSecIdx < 0) return;

      const viewportH = isLandscape
        ? screenHeight - 56
        : screenHeight - (layout.bottomNavHeight + 145);
      const currentScrollY = currentScrollOffsetRef.current || 0;

      if (focusedSection === 'grid') {
        const curSec = availableSections[curSecIdx];
        const nextGridIdx = focusedIndex + numColumns;
        if (nextGridIdx < curSec.data.length) {
          setFocusedIndex(nextGridIdx);
          const nextRow = Math.floor(nextGridIdx / numColumns);
          const carouselsCount = availableSections.filter(
            s => s.id !== 'grid',
          ).length;
          const rowTop =
            getGridTop(carouselsCount) + nextRow * (cardHeight + GAP);
          const rowBottom = rowTop + cardHeight + GAP;
          ensureRangeVisible(rowTop, rowBottom);
        } else if (curSec.hasMore && focusedIndex < curSec.data.length) {
          setFocusedIndex(curSec.data.length);
          flatListRef.current?.scrollToEnd?.({ animated: true });
        }
      } else {
        if (curSecIdx < availableSections.length - 1) {
          const nextSec = availableSections[curSecIdx + 1];
          setFocusedSection(nextSec.id);
          const maxIdx = nextSec.hasMore
            ? nextSec.data.length
            : nextSec.data.length - 1;
          const curSecLeft = carouselScrollLeftMap.current[focusedSection] || 0;
          const visualCol = Math.max(
            0,
            Math.min(visibleCardsCount - 1, focusedIndex - curSecLeft),
          );

          if (nextSec.id === 'grid') {
            const nextIdx = Math.max(0, Math.min(visualCol, maxIdx));
            setFocusedIndex(nextIdx);
            const carouselsCount = availableSections.filter(
              s => s.id !== 'grid',
            ).length;
            const gridTop = getGridTop(carouselsCount);
            ensureRangeVisible(gridTop, gridTop + cardHeight + GAP);
          } else {
            const nextSecLeft = carouselScrollLeftMap.current[nextSec.id] || 0;
            const nextIdx = Math.max(
              0,
              Math.min(maxIdx, nextSecLeft + visualCol),
            );
            setFocusedIndex(nextIdx);
            const bounds = getSectionBounds(nextSec.id, curSecIdx + 1);
            ensureRangeVisible(bounds.top, bounds.bottom);

            if (nextIdx < nextSecLeft) {
              carouselScrollLeftMap.current[nextSec.id] = nextIdx;
              try {
                sectionListRefs.current[nextSec.id]?.scrollToOffset?.({
                  offset: nextIdx * (horizontalCardWidth + GAP),
                  animated: false,
                });
              } catch (e) { }
            } else if (nextIdx >= nextSecLeft + visibleCardsCount) {
              const newLeft = nextIdx - visibleCardsCount + 1;
              carouselScrollLeftMap.current[nextSec.id] = newLeft;
              try {
                sectionListRefs.current[nextSec.id]?.scrollToOffset?.({
                  offset: newLeft * (horizontalCardWidth + GAP),
                  animated: false,
                });
              } catch (e) { }
            }
          }
        }
      }
    },
    onUp: () => {
      clearRestoreScrollTimers();
      if (focusedSection === 'header') {
        navigateHeader('up');
        return;
      }
      if (focusedSection === 'hero') {
        setFocusedSection('header');
        setFocusedHeaderItem('playtime');
        flatListRef.current?.scrollToOffset?.({ offset: 0, animated: true });
        return;
      }
      if (focusedSection === 'controls') {
        if (isHeroVisible) {
          setFocusedSection('hero');
          setFocusedHeroAction('play');
        } else {
          setFocusedSection('header');
          setFocusedHeaderItem('playtime');
        }
        flatListRef.current?.scrollToOffset?.({ offset: 0, animated: true });
        return;
      }

      const curSecIdx = availableSections.findIndex(
        s => s.id === focusedSection,
      );
      if (curSecIdx < 0) return;

      const viewportH = isLandscape
        ? screenHeight - 56
        : screenHeight - (layout.bottomNavHeight + 145);
      const currentScrollY = currentScrollOffsetRef.current || 0;

      if (focusedSection === 'grid') {
        const curSec = availableSections[curSecIdx];
        if (curSec && focusedIndex === curSec.data.length) {
          const lastRowStart =
            Math.floor((curSec.data.length - 1) / numColumns) * numColumns;
          const targetCol = Math.min(
            curSec.data.length - 1,
            lastRowStart + (numColumns > 1 ? 1 : 0),
          );
          setFocusedIndex(Math.max(0, targetCol));
          return;
        }
        if (focusedIndex >= numColumns) {
          const prevGridIdx = focusedIndex - numColumns;
          setFocusedIndex(prevGridIdx);
          const prevRow = Math.floor(prevGridIdx / numColumns);
          const carouselsCount = availableSections.filter(
            s => s.id !== 'grid',
          ).length;
          const rowTop =
            getGridTop(carouselsCount) + prevRow * (cardHeight + GAP);
          ensureRangeVisible(rowTop, rowTop + cardHeight + GAP);
        } else {
          // At top row of grid
          if (curSecIdx > 0) {
            const prevSec = availableSections[curSecIdx - 1];
            setFocusedSection(prevSec.id);
            const maxIdx = prevSec.hasMore
              ? prevSec.data.length
              : prevSec.data.length - 1;
            const prevSecLeft = carouselScrollLeftMap.current[prevSec.id] || 0;
            const visualCol = Math.max(
              0,
              Math.min(visibleCardsCount - 1, focusedIndex % numColumns),
            );
            const nextIdx = Math.max(
              0,
              Math.min(maxIdx, prevSecLeft + visualCol),
            );
            setFocusedIndex(nextIdx);
            const bounds = getSectionBounds(prevSec.id, curSecIdx - 1);
            ensureRangeVisible(bounds.top, bounds.bottom);
          } else if (isHeroVisible) {
            setFocusedSection('hero');
            setFocusedHeroAction('play');
            flatListRef.current?.scrollToOffset?.({
              offset: 0,
              animated: true,
            });
          } else {
            setFocusedSection('header');
            setFocusedHeaderItem(
              filterCategory !== 'all'
                ? 'back'
                : isLandscape
                  ? 'search'
                  : 'sort',
            );
            flatListRef.current?.scrollToOffset?.({
              offset: 0,
              animated: true,
            });
          }
        }
      } else {
        if (curSecIdx > 0) {
          const prevSec = availableSections[curSecIdx - 1];
          setFocusedSection(prevSec.id);
          const maxIdx = prevSec.hasMore
            ? prevSec.data.length
            : prevSec.data.length - 1;
          const curSecLeft = carouselScrollLeftMap.current[focusedSection] || 0;
          const visualCol = Math.max(
            0,
            Math.min(visibleCardsCount - 1, focusedIndex - curSecLeft),
          );
          const prevSecLeft = carouselScrollLeftMap.current[prevSec.id] || 0;
          const nextIdx = Math.max(
            0,
            Math.min(maxIdx, prevSecLeft + visualCol),
          );
          setFocusedIndex(nextIdx);
          const bounds = getSectionBounds(prevSec.id, curSecIdx - 1);
          if (curSecIdx === 1 && isHeroVisible) {
            flatListRef.current?.scrollToOffset?.({
              offset: 0,
              animated: true,
            });
          } else {
            ensureRangeVisible(bounds.top, bounds.bottom);
          }

          if (nextIdx < prevSecLeft) {
            carouselScrollLeftMap.current[prevSec.id] = nextIdx;
            try {
              sectionListRefs.current[prevSec.id]?.scrollToOffset?.({
                offset: nextIdx * (horizontalCardWidth + GAP),
                animated: false,
              });
            } catch (e) { }
          } else if (nextIdx >= prevSecLeft + visibleCardsCount) {
            const newLeft = nextIdx - visibleCardsCount + 1;
            carouselScrollLeftMap.current[prevSec.id] = newLeft;
            try {
              sectionListRefs.current[prevSec.id]?.scrollToOffset?.({
                offset: newLeft * (horizontalCardWidth + GAP),
                animated: false,
              });
            } catch (e) { }
          }
        } else if (isHeroVisible) {
          if (!isLandscape && isPortraitFullBleed) {
            setFocusedSection('controls');
            setFocusedPortraitControl('sort');
          } else {
            setFocusedSection('hero');
            setFocusedHeroAction('play');
          }
          flatListRef.current?.scrollToOffset?.({
            offset: 0,
            animated: true,
          });
        } else {
          setFocusedSection('header');
          setFocusedHeaderItem(
            filterCategory !== 'all' ? 'back' : isLandscape ? 'search' : 'sort',
          );
          flatListRef.current?.scrollToOffset?.({
            offset: 0,
            animated: true,
          });
        }
      }
    },
    onSelect: () => {
      if (focusedSection === 'header') {
        switch (focusedHeaderItem) {
          case 'playtime':
            setShowPlaytimeModal(true);
            refreshLiveCloudPlaytime();
            break;
          case 'search':
            handleOpenSearch();
            break;
          case 'sort':
            setShowSortModal(true);
            break;
          case 'filter':
            setShowFilterModal(true);
            break;
          case 'region':
            setShowRegionModal(true);
            break;
          case 'settings':
            navigation.navigate('Settings');
            break;
          case 'back':
            if (
              !isLandscape &&
              (portraitSearchOpen || keyword.length > 0) &&
              filterCategory === 'all'
            ) {
              handleClosePortraitSearch();
            } else {
              handleBackToHome();
            }
            break;
        }
        return;
      }

      if (focusedSection === 'controls') {
        if (focusedPortraitControl === 'sort') {
          setShowSortModal(true);
        } else {
          setShowFilterModal(true);
        }
        return;
      }

      if (focusedSection === 'hero') {
        const activeHeroItem =
          heroPreviewItem ||
          heroItems[Math.min(heroIndex, Math.max(0, heroItems.length - 1))];
        if (!activeHeroItem) return;
        if (focusedHeroAction === 'play') {
          handleDirectPlay(activeHeroItem);
        } else {
          handleToggleStar(activeHeroItem);
        }
        return;
      }

      const curSec = availableSections.find(s => s.id === focusedSection);
      if (!curSec) return;

      if (curSec.hasMore && focusedIndex === curSec.data.length) {
        if (focusedSection === 'grid') {
          loadMoreData();
        } else {
          handleShowAll(curSec.categoryKey);
        }
        return;
      }

      if (!curSec.data[focusedIndex]) return;
      handleViewDetail(curSec.data[focusedIndex]);
    },
    onActionX: () => {
      const curSec = availableSections.find(s => s.id === focusedSection);
      if (!curSec || !curSec.data[focusedIndex]) return;
      handleDirectPlay(curSec.data[focusedIndex]);
    },
    onActionY: () => {
      if (
        !isLandscape &&
        (focusedSection === 'hero' ||
          focusedSection === 'controls' ||
          (focusedSection === 'header' && isPortraitFullBleed))
      ) {
        handleOpenSearch();
        return;
      }
      if (focusedSection === 'header' || focusedSection === 'grid') {
        setShowSortModal(true);
        return;
      }
      const curSec = availableSections.find(s => s.id === focusedSection);
      if (curSec && curSec.hasMore && curSec.categoryKey) {
        handleShowAll(curSec.categoryKey);
      }
    },
    onBack: () => {
      if (isSearchInputFocused) {
        searchInputRef.current?.blur();
        setIsSearchInputFocused(false);
        Keyboard.dismiss();
      } else if (keyword.length > 0) {
        handleClearSearch();
      } else if (!isLandscape && portraitSearchOpen) {
        setPortraitSearchOpen(false);
      } else if (filterCategory !== 'all') {
        handleBackToHome();
      } else {
        navigation.goBack();
      }
    },
    onLB: () => {
      if (filterCategory === 'favorites') {
        handleShowAll('play_gamepass');
      } else if (filterCategory === 'play_gamepass') {
        handleBackToHome();
      }
    },
    onRB: () => {
      if (filterCategory === 'all') {
        handleShowAll('play_gamepass');
      } else if (filterCategory === 'play_gamepass') {
        handleShowAll('favorites');
      } else if (filterCategory === 'favorites') {
        navigation.navigate('Friends');
      }
    },
    onLT: () => {
      const nextOffset = Math.max(
        0,
        (currentScrollOffsetRef.current || 0) - Math.round(screenHeight * 0.65),
      );
      flatListRef.current?.scrollToOffset?.({ offset: nextOffset, animated: true });
    },
    onRT: () => {
      const nextOffset =
        (currentScrollOffsetRef.current || 0) + Math.round(screenHeight * 0.65);
      flatListRef.current?.scrollToOffset?.({ offset: nextOffset, animated: true });
    },
    onRightStickUp: () => {
      const nextOffset = Math.max(
        0,
        (currentScrollOffsetRef.current || 0) - 160,
      );
      flatListRef.current?.scrollToOffset?.({ offset: nextOffset, animated: false });
    },
    onRightStickDown: () => {
      const nextOffset = (currentScrollOffsetRef.current || 0) + 160;
      flatListRef.current?.scrollToOffset?.({ offset: nextOffset, animated: false });
    },
    onMenu: () => {
      setMoreFocusedIndex(0);
      setShowMoreModal(prev => !prev);
    },
  });

  // Controller trap for the More quick-actions modal
  useGamepadNavigation({
    enabled: isScreenFocused && showMoreModal,
    priority: 25,
    onUp: () => {
      setMoreFocusedIndex(prev => (prev > 0 ? prev - 1 : 4));
    },
    onDown: () => {
      setMoreFocusedIndex(prev => (prev < 4 ? prev + 1 : 0));
    },
    onSelect: () => {
      setShowMoreModal(false);
      if (moreFocusedIndex === 0) {
        setTimeout(() => handleOpenSearch(), 80);
      } else if (moreFocusedIndex === 1) navigation.navigate('Friends');
      else if (moreFocusedIndex === 2) navigation.navigate('Achivements');
      else if (moreFocusedIndex === 3) navigation.navigate('History');
      else if (moreFocusedIndex === 4) navigation.navigate('Settings');
    },
    onBack: () => setShowMoreModal(false),
    onMenu: () => setShowMoreModal(false),
  });

  const sectionRefCallbacks = React.useMemo(() => {
    const prefixes = ['recent', 'free_ads', 'gp', 'new', 'ubi', 'own', 'leave'];
    const map: Record<string, (ref: any) => void> = {};
    prefixes.forEach(prefix => {
      map[prefix] = (ref: any) => {
        sectionListRefs.current[prefix] = ref;
      };
    });
    return map;
  }, []);

  const momentumCallbacks = React.useMemo(() => {
    const prefixes = ['recent', 'free_ads', 'gp', 'new', 'ubi', 'own', 'leave'];
    const map: Record<string, (e: any) => void> = {};
    prefixes.forEach(prefix => {
      map[prefix] = (e: any) => {
        const offsetX = e.nativeEvent.contentOffset.x;
        const leftIdx = Math.max(
          0,
          Math.floor(offsetX / (horizontalCardWidth + 10)),
        );
        carouselScrollLeftMap.current[prefix] = leftIdx;
      };
    });
    return map;
  }, [horizontalCardWidth]);

  const isCarouselSectionActive =
    isGamepadActive &&
    focusedSection !== 'grid' &&
    focusedSection !== 'header' &&
    focusedSection !== 'hero' &&
    focusedSection !== 'controls';
  const activeCarouselSection = isCarouselSectionActive ? focusedSection : null;
  const activeCarouselIndex = isCarouselSectionActive ? focusedIndex : -1;

  const handleNavSelect = React.useCallback(
    (key: CloudNavKey) => {
      if (key === 'home') {
        setPortraitSearchOpen(false);
        handleBackToHome();
      } else if (key === 'gamepass') {
        setPortraitSearchOpen(false);
        handleShowAll('play_gamepass');
      } else if (key === 'favorites') {
        setPortraitSearchOpen(false);
        handleShowAll('favorites');
      } else if (key === 'friends') {
        navigation.navigate('Friends');
      } else if (key === 'more') {
        setShowMoreModal(true);
      }
    },
    [handleBackToHome, handleShowAll, navigation],
  );

  const activeNavKey: CloudNavKey =
    filterCategory === 'play_gamepass'
      ? 'gamepass'
      : filterCategory === 'favorites'
        ? 'favorites'
        : 'home';

  const handleSelectHeroIndex = React.useCallback((idx: number) => {
    setHeroPreviewItem(null);
    setHeroIndex(idx);
  }, []);

  const carouselsHeader = React.useMemo(() => {
    if (filterCategory !== 'all' || keyword.length > 0) {
      return null;
    }

    return (
      <View style={styles.carouselsContainer}>
        {layout.showHero && heroItems.length > 0 && !portraitSearchOpen && (
          <View
            style={{
              marginHorizontal: -PADDING_H,
              marginTop: 0,
              marginBottom: !isLandscape
                ? 12
                : layout.isTvMode
                  ? 18
                  : layout.isCompactHeight
                    ? 10
                    : 14,
            }}>
            <CloudHeroBanner
              items={heroItems}
              activeIndex={heroIndex}
              previewItem={heroPreviewItem}
              onSelectIndex={handleSelectHeroIndex}
              height={layout.heroHeight}
              paddingH={PADDING_H}
              isTvMode={layout.isTvMode}
              compact={layout.isCompactHeight}
              portrait={!isLandscape}
              isGamepadActive={isGamepadActive}
              focusedAction={
                isGamepadActive && focusedSection === 'hero'
                  ? focusedHeroAction
                  : null
              }
              accentColor={primary}
              isStarred={isItemStarred}
              onPlay={handleDirectPlay}
              onOpenDetail={handleViewDetail}
              onToggleStar={handleToggleStar}
            />
          </View>
        )}
        {!isLandscape && isPortraitFullBleed && (
          <View style={styles.portraitUtilityRow}>
            <View style={styles.portraitUtilityButtons}>
              <Pressable
                focusable={true}
                onPress={() => setShowSortModal(true)}
                accessibilityLabel={t('Sort', { defaultValue: 'Sort' })}
                accessibilityRole="button"
                style={({ pressed, focused }: any) => [
                  styles.portraitUtilityPill,
                  isLight && styles.portraitPillLight,
                  sortBy !== 'relevance' && {
                    borderColor: primary + '66',
                    backgroundColor: primary + '1A',
                  },
                  ((isGamepadActive &&
                    focusedSection === 'controls' &&
                    focusedPortraitControl === 'sort') ||
                    focused) && [
                    styles.pillButtonFocused,
                    { borderColor: isLight ? primary : '#FFFFFF' },
                  ],
                  pressed && { opacity: 0.78 },
                ]}>
                <Icon
                  source="sort-variant"
                  size={15}
                  color={
                    sortBy !== 'relevance'
                      ? primary
                      : isLight
                        ? '#374151'
                        : '#E5E7EB'
                  }
                />
                <Text
                  style={[
                    styles.portraitUtilityText,
                    isLight && styles.countTextLight,
                    sortBy !== 'relevance' && { color: primary },
                  ]}>
                  {t('Sort', { defaultValue: 'Sort' })}
                </Text>
              </Pressable>

              <Pressable
                focusable={true}
                onPress={() => setShowFilterModal(true)}
                accessibilityLabel={t('Filter', { defaultValue: 'Filter' })}
                accessibilityRole="button"
                style={({ pressed, focused }: any) => [
                  styles.portraitUtilityPill,
                  isLight && styles.portraitPillLight,
                  ((isGamepadActive &&
                    focusedSection === 'controls' &&
                    focusedPortraitControl === 'filter') ||
                    focused) && [
                    styles.pillButtonFocused,
                    { borderColor: isLight ? primary : '#FFFFFF' },
                  ],
                  pressed && { opacity: 0.78 },
                ]}>
                <Icon
                  source="filter-variant"
                  size={15}
                  color={isLight ? '#374151' : '#E5E7EB'}
                />
                <Text
                  style={[
                    styles.portraitUtilityText,
                    isLight && styles.countTextLight,
                  ]}>
                  {t('Filter', { defaultValue: 'Filter' })}
                </Text>
              </Pressable>
            </View>

            <Text
              style={[
                styles.portraitUtilityCount,
                isLight && styles.countTextLight,
              ]}>
              {`${filteredTitles.length} ${t('Game available')}`}
            </Text>
          </View>
        )}
        <CarouselSection
          title={t('Jump back in')}
          data={recentTitles}
          categoryKey="recent"
          idPrefix="recent"
          isSectionActive={activeCarouselSection === 'recent'}
          focusedIndex={activeCarouselSection === 'recent' ? activeCarouselIndex : -1}
          isGamepadActive={isGamepadActive}
          hidePlayButton={shouldHidePlayButton}
          horizontalCardWidth={horizontalCardWidth}
          horizontalCardHeight={horizontalCardHeight}
          cardVariant={layout.cardVariant}
          gap={GAP}
          isTvMode={layout.isTvMode}
          showAccentBar={layout.showHero}
          isLandscape={isLandscape}
          isLight={isLight}
          primary={primary}
          onPress={handleViewDetail}
          onPlayPress={handleDirectPlay}
          onShowAll={handleShowAll}
          sectionRefCallback={sectionRefCallbacks.recent}
          onMomentumScrollEndCallback={momentumCallbacks.recent}
          onSectionLayout={handleSectionLayout}
          t={t}
        />
        {showDeferredCarousels && showFreeWithAds && freeWithAdsTitlesList.length > 0 && (
          <CarouselSection
            title={t('Stream for free with ads')}
            subtitle={t('StreamForFreeWithAdsDesc')}
            data={freeWithAdsTitlesList}
            categoryKey="free_ads"
            idPrefix="free_ads"
            isSectionActive={activeCarouselSection === 'free_ads'}
            focusedIndex={activeCarouselSection === 'free_ads' ? activeCarouselIndex : -1}
            isGamepadActive={isGamepadActive}
            hidePlayButton={shouldHidePlayButton}
            horizontalCardWidth={horizontalCardWidth}
            horizontalCardHeight={horizontalCardHeight}
            cardVariant={layout.cardVariant}
            gap={GAP}
            isTvMode={layout.isTvMode}
            showAccentBar={layout.showHero}
            isLandscape={isLandscape}
            isLight={isLight}
            primary={primary}
            onPress={handleViewDetail}
            onPlayPress={handleDirectPlay}
            onShowAll={handleShowAll}
            sectionRefCallback={sectionRefCallbacks.free_ads}
            onMomentumScrollEndCallback={momentumCallbacks.free_ads}
            onSectionLayout={handleSectionLayout}
            t={t}
          />
        )}
        {showDeferredCarousels && (
          <>
            <CarouselSection
              title={t('Play with Game Pass')}
              data={playWithGamePassTitles}
              categoryKey="play_gamepass"
              idPrefix="gp"
              isSectionActive={activeCarouselSection === 'gp'}
              focusedIndex={activeCarouselSection === 'gp' ? activeCarouselIndex : -1}
              isGamepadActive={isGamepadActive}
              hidePlayButton={shouldHidePlayButton}
              horizontalCardWidth={horizontalCardWidth}
              horizontalCardHeight={horizontalCardHeight}
              cardVariant={layout.cardVariant}
              gap={GAP}
              isTvMode={layout.isTvMode}
              showAccentBar={layout.showHero}
              isLandscape={isLandscape}
              isLight={isLight}
              primary={primary}
              onPress={handleViewDetail}
              onPlayPress={handleDirectPlay}
              onShowAll={handleShowAll}
              sectionRefCallback={sectionRefCallbacks.gp}
              onMomentumScrollEndCallback={momentumCallbacks.gp}
              onSectionLayout={handleSectionLayout}
              t={t}
            />
            <CarouselSection
              title={t('Recently Added')}
              data={newTitles}
              categoryKey="new"
              idPrefix="new"
              isSectionActive={activeCarouselSection === 'new'}
              focusedIndex={activeCarouselSection === 'new' ? activeCarouselIndex : -1}
              isGamepadActive={isGamepadActive}
              hidePlayButton={shouldHidePlayButton}
              horizontalCardWidth={horizontalCardWidth}
              horizontalCardHeight={horizontalCardHeight}
              cardVariant={layout.cardVariant}
              gap={GAP}
              isTvMode={layout.isTvMode}
              showAccentBar={layout.showHero}
              isLandscape={isLandscape}
              isLight={isLight}
              primary={primary}
              onPress={handleViewDetail}
              onPlayPress={handleDirectPlay}
              onShowAll={handleShowAll}
              sectionRefCallback={sectionRefCallbacks.new}
              onMomentumScrollEndCallback={momentumCallbacks.new}
              onSectionLayout={handleSectionLayout}
              t={t}
            />
            {!isFreeTier && (
              <CarouselSection
                title={t('Ubisoft+ Classic')}
                data={ubisoftTitles}
                categoryKey="ubisoft"
                idPrefix="ubi"
                isSectionActive={activeCarouselSection === 'ubi'}
                focusedIndex={activeCarouselSection === 'ubi' ? activeCarouselIndex : -1}
                isGamepadActive={isGamepadActive}
                hidePlayButton={shouldHidePlayButton}
                horizontalCardWidth={horizontalCardWidth}
                horizontalCardHeight={horizontalCardHeight}
                cardVariant={layout.cardVariant}
                gap={GAP}
                isTvMode={layout.isTvMode}
                showAccentBar={layout.showHero}
                isLandscape={isLandscape}
                isLight={isLight}
                primary={primary}
                onPress={handleViewDetail}
                onPlayPress={handleDirectPlay}
                onShowAll={handleShowAll}
                sectionRefCallback={sectionRefCallbacks.ubi}
                onMomentumScrollEndCallback={momentumCallbacks.ubi}
                onSectionLayout={handleSectionLayout}
                t={t}
              />
            )}
            <CarouselSection
              title={t('Stream your own game')}
              data={streamYourOwnTitles}
              categoryKey="own"
              idPrefix="own"
              isSectionActive={activeCarouselSection === 'own'}
              focusedIndex={activeCarouselSection === 'own' ? activeCarouselIndex : -1}
              isGamepadActive={isGamepadActive}
              hidePlayButton={shouldHidePlayButton}
              horizontalCardWidth={horizontalCardWidth}
              horizontalCardHeight={horizontalCardHeight}
              cardVariant={layout.cardVariant}
              gap={GAP}
              isTvMode={layout.isTvMode}
              showAccentBar={layout.showHero}
              isLandscape={isLandscape}
              isLight={isLight}
              primary={primary}
              onPress={handleViewDetail}
              onPlayPress={handleDirectPlay}
              onShowAll={handleShowAll}
              sectionRefCallback={sectionRefCallbacks.own}
              onMomentumScrollEndCallback={momentumCallbacks.own}
              onSectionLayout={handleSectionLayout}
              t={t}
            />
            <CarouselSection
              title={t('Leaving soon')}
              data={leavingSoonList}
              categoryKey="leaving"
              idPrefix="leave"
              isSectionActive={activeCarouselSection === 'leave'}
              focusedIndex={activeCarouselSection === 'leave' ? activeCarouselIndex : -1}
              isGamepadActive={isGamepadActive}
              hidePlayButton={shouldHidePlayButton}
              horizontalCardWidth={horizontalCardWidth}
              horizontalCardHeight={horizontalCardHeight}
              cardVariant={layout.cardVariant}
              gap={GAP}
              isTvMode={layout.isTvMode}
              showAccentBar={layout.showHero}
              isLandscape={isLandscape}
              isLight={isLight}
              primary={primary}
              onPress={handleViewDetail}
              onPlayPress={handleDirectPlay}
              onShowAll={handleShowAll}
              sectionRefCallback={sectionRefCallbacks.leave}
              onMomentumScrollEndCallback={momentumCallbacks.leave}
              onSectionLayout={handleSectionLayout}
              t={t}
            />
          </>
        )}
        <View
          style={styles.catalogDividerHeader}
          onLayout={e => {
            gridTopRef.current =
              e.nativeEvent.layout.y + e.nativeEvent.layout.height;
          }}>
          <Text
            style={[
              styles.catalogSectionTitle,
              isLight && styles.catalogSectionTitleLight,
            ]}>
            {t('All')}
          </Text>
        </View>
      </View>
    );
  }, [
    filterCategory,
    keyword,
    recentTitles,
    favoriteTitles,
    showFreeWithAds,
    freeWithAdsTitlesList,
    playWithGamePassTitles,
    newTitles,
    isFreeTier,
    showDeferredCarousels,
    ubisoftTitles,
    streamYourOwnTitles,
    leavingSoonList,
    horizontalCardWidth,
    horizontalCardHeight,
    layout.cardVariant,
    layout.showHero,
    layout.heroHeight,
    layout.isCompactHeight,
    layout.isTvMode,
    GAP,
    PADDING_H,
    heroItems,
    heroIndex,
    heroPreviewItem,
    focusedSection,
    focusedHeroAction,
    focusedPortraitControl,
    isPortraitFullBleed,
    sortBy,
    filteredTitles.length,
    starTitles,
    primary,
    isLight,
    isLandscape,
    isGamepadActive,
    portraitSearchOpen,
    shouldHidePlayButton,
    activeCarouselSection,
    activeCarouselIndex,
    handleViewDetail,
    handleDirectPlay,
    handleShowAll,
    handleSelectHeroIndex,
    sectionRefCallbacks,
    momentumCallbacks,
    handleSectionLayout,
    t,
  ]);

  const portraitHeaderScrimOpacity = React.useRef(new Animated.Value(0)).current;
  const portraitScrolledPastHeroRef = React.useRef(false);
  const [headerScrimMounted, setHeaderScrimMounted] = React.useState(false);

  React.useEffect(() => {
    if (!isAnyFullBleed && (portraitScrolledPastHeroRef.current || headerScrimMounted)) {
      portraitScrolledPastHeroRef.current = false;
      portraitHeaderScrimOpacity.setValue(0);
      setHeaderScrimMounted(false);
    }
  }, [isAnyFullBleed, headerScrimMounted, portraitHeaderScrimOpacity]);

  const handleGridScroll = React.useCallback(
    (e: any) => {
      const y = e.nativeEvent.contentOffset.y;
      currentScrollOffsetRef.current = y;
      if (isAnyFullBleed) {
        const threshold = Math.max(60, layout.heroHeight - (isLandscape ? 72 : 96));
        const passed = y > threshold;
        if (passed !== portraitScrolledPastHeroRef.current) {
          portraitScrolledPastHeroRef.current = passed;
          if (passed) {
            setHeaderScrimMounted(true);
          }
          Animated.timing(portraitHeaderScrimOpacity, {
            toValue: passed ? 1 : 0,
            duration: 180,
            useNativeDriver: true,
          }).start(({ finished }) => {
            if (finished && !portraitScrolledPastHeroRef.current) {
              setHeaderScrimMounted(false);
            }
          });
        }
      }
    },
    [isAnyFullBleed, isLandscape, layout.heroHeight, portraitHeaderScrimOpacity],
  );

  // Grid item renderer with stabilized focus index
  const focusedGridIndex =
    isGamepadActive && focusedSection === 'grid' ? focusedIndex : -1;
  const renderGridItem = React.useCallback(
    ({ item, index }: { item: any; index: number }) => (
      <XStreamingGameCard
        titleItem={item}
        width={cardWidth}
        height={cardHeight}
        variant={layout.cardVariant}
        onPress={handleViewDetail}
        onPlayPress={handleDirectPlay}
        hasTVPreferredFocus={false}
        isFocused={focusedGridIndex === index}
        hidePlayButton={shouldHidePlayButton}
      />
    ),
    [
      cardWidth,
      cardHeight,
      layout.cardVariant,
      handleViewDetail,
      handleDirectPlay,
      focusedGridIndex,
      shouldHidePlayButton,
    ],
  );

  const itemKeyExtractor = React.useCallback(
    (item: any, index: number) =>
      item.productId || item.titleId || item.XCloudTitleId || `grid_${index}`,
    [],
  );

  // Sort label display
  const sortLabel = React.useMemo(() => {
    switch (sortBy) {
      case 'az':
        return 'Sort: A - Z';
      case 'za':
        return 'Sort: Z - A';
      case 'newest':
        return `Sort: ${t('Newest')}`;
      default:
        return t('Sort: Relevance');
    }
  }, [sortBy, t]);

  // Filter label display
  const filterLabel = React.useMemo(() => {
    switch (filterCategory) {
      case 'favorites':
        return t('Stars');
      case 'free_ads':
        return t('Stream for free with ads');
      case 'new':
        return t('Recently Added');
      case 'touch':
        return t('Play with touch');
      case 'play_gamepass':
        return t('Play with Game Pass');
      case 'ubisoft':
        return t('Ubisoft+ Classic');
      case 'own':
        return t('Stream your own game');
      case 'leaving':
        return t('Leaving soon');
      case 'recent':
        return t('Recently');
      default:
        return t('Filters');
    }
  }, [filterCategory, t]);

  // Footer loading indicator & Load more button
  const renderListFooter = () => {
    if (!pagedTitles.length) return null;

    const hasMore = currentPage < totalPages;
    const isLoadMoreFocused =
      isGamepadActive &&
      focusedSection === 'grid' &&
      focusedIndex === pagedTitles.length;

    return (
      <View style={styles.footerWrap}>
        {hasMore ? (
          <Pressable
            focusable={true}
            onPress={loadMoreData}
            style={({ pressed, focused }: any) => [
              styles.loadMoreButton,
              isLight && styles.loadMoreButtonLight,
              {
                backgroundColor: isLight
                  ? 'rgba(0, 0, 0, 0.05)'
                  : 'rgba(255, 255, 255, 0.08)',
                borderColor: primary + '55',
              },
              (isLoadMoreFocused || focused) && [
                styles.loadMoreButtonFocused,
                { borderColor: isLight ? primary : '#FFFFFF' },
              ],
              pressed && { opacity: 0.7 },
            ]}>
            {loadingMore ? (
              <ActivityIndicator size="small" color={primary} />
            ) : (
              <View style={styles.loadMoreContent}>
                <Icon source="chevron-down" size={20} color={primary} />
                <Text
                  style={[
                    styles.loadMoreText,
                    { color: isLight ? '#1F2937' : '#FFFFFF' },
                  ]}>
                  {t('Load more')}
                </Text>
                <Text
                  style={[
                    styles.loadMoreCountText,
                    { color: isLight ? '#6B7280' : '#9CA3AF' },
                  ]}>
                  {`(${pagedTitles.length} / ${filteredTitles.length})`}
                </Text>
              </View>
            )}
          </Pressable>
        ) : (
          filteredTitles.length > 12 && (
            <Text
              style={[
                styles.allLoadedText,
                { color: isLight ? '#6B7280' : '#9CA3AF' },
              ]}>
              {`${filteredTitles.length} ${t('Game available')}`}
            </Text>
          )
        )}
      </View>
    );
  };

  const isRegionFocused =
    isGamepadActive &&
    focusedSection === 'header' &&
    focusedHeaderItem === 'region';
  const isSettingsFocused =
    isGamepadActive &&
    focusedSection === 'header' &&
    focusedHeaderItem === 'settings';
  const isPlaytimeFocused =
    isGamepadActive &&
    focusedSection === 'header' &&
    focusedHeaderItem === 'playtime';
  const isSearchFocused =
    isGamepadActive &&
    focusedSection === 'header' &&
    focusedHeaderItem === 'search';
  const isSortFocused =
    isGamepadActive &&
    focusedSection === 'header' &&
    focusedHeaderItem === 'sort';
  const isFilterFocused =
    isGamepadActive &&
    focusedSection === 'header' &&
    focusedHeaderItem === 'filter';
  const isBackFocused =
    isGamepadActive &&
    focusedSection === 'header' &&
    focusedHeaderItem === 'back';

  // Contextual hints for gamepad HUD
  const gamepadHints: GamepadHintItem[] = React.useMemo(() => {
    if (showMoreModal) {
      return [
        { button: 'A', label: t('Select') },
        { button: 'B', label: t('Close') || t('Back') },
      ];
    }

    if (showRegionModal || showSortModal || showFilterModal) {
      return [
        { button: 'A', label: t('Select') },
        { button: 'B', label: t('Back') },
      ];
    }

    if (showTutorial || showUsbWarnModal || showPlaytimeModal) {
      return [
        { button: 'A', label: t('Confirm') || 'OK' },
        { button: 'B', label: t('Back') },
      ];
    }

    if (focusedSection === 'hero') {
      const hints: GamepadHintItem[] = [
        {
          button: 'A',
          label: focusedHeroAction === 'play' ? t('Play') : t('Stars', { defaultValue: 'Favorites' }),
        },
      ];
      if (!isLandscape) {
        hints.push({ button: 'Y', label: t('Search', { defaultValue: 'Search' }) });
      }
      hints.push(
        { button: 'MENU', label: t('More') },
        { button: 'B', label: t('Back') },
      );
      return hints;
    }

    if (focusedSection === 'controls') {
      return [
        { button: 'A', label: t('Select') },
        { button: 'Y', label: t('Search', { defaultValue: 'Search' }) },
        { button: 'B', label: t('Back') },
      ];
    }

    if (focusedSection === 'header') {
      const hints: GamepadHintItem[] = [
        {
          button: 'A',
          label: focusedHeaderItem === 'back' ? t('Back') : t('Select'),
        },
      ];
      if (!isLandscape && isPortraitFullBleed) {
        hints.push({ button: 'Y', label: t('Search', { defaultValue: 'Search' }) });
      }
      hints.push({ button: 'B', label: t('Back') });
      return hints;
    }

    if (availableSections.length === 1 && availableSections[0].id === 'grid') {
      const gridSec = availableSections[0];
      const isLoadMoreFocused =
        gridSec.hasMore && focusedIndex === gridSec.data.length;
      if (isLoadMoreFocused) {
        return [
          { button: 'A', label: t('Load more') },
          { button: 'B', label: t('Back') },
        ];
      }
      return [
        { button: 'A', label: t('Details') },
        { button: 'X', label: t('Direct Play') },
        { button: 'Y', label: t('Sort') },
        { button: 'B', label: t('Back') },
      ];
    }

    const curSec = availableSections.find(s => s.id === focusedSection);
    if (curSec) {
      const isFooterFocused =
        curSec.hasMore && focusedIndex === curSec.data.length;
      if (isFooterFocused) {
        if (focusedSection === 'grid') {
          return [
            { button: 'A', label: t('Load more') },
            { button: 'Y', label: t('Sort') },
            { button: 'B', label: t('Back') },
          ];
        }
        return [
          { button: 'A', label: t('Show all') },
          { button: 'B', label: t('Back') },
        ];
      }
      if (curSec.hasMore && curSec.categoryKey) {
        return [
          { button: 'A', label: t('Details') },
          { button: 'X', label: t('Direct Play') },
          { button: 'Y', label: t('Show all') },
          { button: 'MENU', label: t('More') },
          { button: 'B', label: t('Back') },
        ];
      }
      return [
        { button: 'A', label: t('Details') },
        { button: 'X', label: t('Direct Play') },
        { button: 'B', label: t('Back') },
      ];
    }

    return [
      { button: 'A', label: t('Select') },
      { button: 'B', label: t('Back') },
    ];
  }, [
    showRegionModal,
    showPlaytimeModal,
    showSortModal,
    showFilterModal,
    showTutorial,
    showUsbWarnModal,
    showMoreModal,
    focusedSection,
    focusedHeaderItem,
    focusedHeroAction,
    isLandscape,
    isPortraitFullBleed,
    availableSections,
    focusedIndex,
    t,
  ]);

  return (
    <View
      style={[
        styles.rootContainer,
        { backgroundColor: 'transparent' },
      ]}
      onTouchStart={() => {
        if (!Platform.isTV) setIsGamepadActive(false);
      }}>
      <StatusBar
        barStyle={isLight && !isAnyFullBleed ? 'dark-content' : 'light-content'}
        backgroundColor="transparent"
        translucent={true}
      />
      <Spinner
        loading={loading}
        text={t('Loading...')}
      />

      {!isLimited && (
        <View style={layout.showSidebar ? styles.shellRow : styles.shellCol}>
          {layout.showSidebar && (
            <CloudSidebar
              layout={layout}
              activeKey={activeNavKey}
              onSelect={handleNavSelect}
              accentColor={primary}
              gamerpic={gamerpic}
              gamertag={gamertag}
              tierTint={displayTier !== 'Free' ? tierBadgeMeta.tint : undefined}
              showNavHints={isGamepadActive || Platform.isTV}
              onProfilePress={() => {
                setShowPlaytimeModal(true);
                refreshLiveCloudPlaytime();
              }}
            />
          )}
          <View
            style={[
              styles.mainContainer,
              layout.showSidebar && { paddingRight: layout.safeRight },
            ]}>
          {/* Header row: Floating minimal pills over Portrait Full-Bleed Hero, compact 1-line on Portrait Search/Category, unchanged on Landscape */}
          {!isLandscape ? (
            <View
              pointerEvents="box-none"
              style={[
                isPortraitFullBleed
                  ? styles.portraitFloatingHeader
                  : [styles.portraitCompactHeader, isLight && styles.topHeaderLight],
                {
                  paddingLeft: PADDING_H,
                  paddingRight: PADDING_H,
                  paddingTop: Math.max(layout.safeTop + 6, 14),
                },
              ]}>
              {isPortraitFullBleed && headerScrimMounted && (
                <Animated.View
                  pointerEvents="none"
                  renderToHardwareTextureAndroid={true}
                  style={[
                    styles.portraitScrolledScrim,
                    { opacity: portraitHeaderScrimOpacity },
                  ]}>
                  <Svg width="100%" height="100%" pointerEvents="none">
                    <Defs>
                      <LinearGradient
                        id="portraitHeaderTopScrim"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1">
                        <Stop
                          offset="0"
                          stopColor={isLight ? '#0C0F16' : '#080A10'}
                          stopOpacity={isLight ? '0.74' : '0.92'}
                        />
                        <Stop
                          offset="0.52"
                          stopColor={isLight ? '#0C0F16' : '#080A10'}
                          stopOpacity={isLight ? '0.48' : '0.72'}
                        />
                        <Stop
                          offset="0.80"
                          stopColor={isLight ? '#0C0F16' : '#080A10'}
                          stopOpacity={isLight ? '0.16' : '0.28'}
                        />
                        <Stop
                          offset="1"
                          stopColor={isLight ? '#0C0F16' : '#080A10'}
                          stopOpacity="0"
                        />
                      </LinearGradient>
                    </Defs>
                    <Rect
                      width="100%"
                      height="100%"
                      fill="url(#portraitHeaderTopScrim)"
                    />
                  </Svg>
                </Animated.View>
              )}
              <View style={styles.portraitHeaderRow}>
                <Pressable
                  focusable={true}
                  onPress={() => {
                    setShowPlaytimeModal(true);
                    refreshLiveCloudPlaytime();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={gamertag || t('Profile', { defaultValue: 'Profile' })}
                  style={({ pressed, focused }: any) => [
                    styles.portraitProfilePill,
                    !isPortraitFullBleed && isLight && styles.portraitPillLight,
                    (isPlaytimeFocused || focused) && [
                      styles.headerButtonFocused,
                      { borderColor: isPortraitFullBleed ? '#FFFFFF' : primary },
                    ],
                    pressed && { opacity: 0.78 },
                  ]}>
                  <View
                    style={[
                      styles.portraitAvatarRing,
                      {
                        borderColor:
                          displayTier !== 'Free' ? tierBadgeMeta.tint : primary,
                      },
                    ]}>
                    {gamerpic ? (
                      <Image
                        source={{ uri: gamerpic }}
                        style={styles.portraitAvatarImg}
                      />
                    ) : (
                      <XboxLogo
                        size={20}
                        color={displayTier !== 'Free' ? tierBadgeMeta.tint : primary}
                      />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.portraitGamertag,
                      !isPortraitFullBleed && isLight && styles.gamertagTextLight,
                    ]}
                    numberOfLines={1}>
                    {gamertag}
                  </Text>
                </Pressable>

                <View style={styles.headerRightActions}>
                  <Pressable
                    focusable={true}
                    onPress={() => setShowRegionModal(true)}
                    accessibilityRole="button"
                    accessibilityLabel={currentRegionInfo.code}
                    style={({ pressed, focused }: any) => [
                      styles.portraitActionPill,
                      !isPortraitFullBleed && isLight && styles.portraitPillLight,
                      (isRegionFocused || focused) && [
                        styles.headerButtonFocused,
                        { borderColor: isPortraitFullBleed ? '#FFFFFF' : primary },
                      ],
                      pressed && { opacity: 0.78 },
                    ]}>
                    <Text style={styles.portraitRegionFlag}>
                      {currentRegionInfo.flag}
                    </Text>
                    <Text
                      style={[
                        styles.portraitRegionCode,
                        !isPortraitFullBleed && isLight && styles.serverCodeLight,
                      ]}>
                      {currentRegionInfo.code}
                    </Text>
                  </Pressable>

                  <Pressable
                    focusable={true}
                    accessibilityRole="button"
                    accessibilityLabel={t('Settings')}
                    onPress={() => navigation.navigate('Settings')}
                    style={({ pressed, focused }: any) => [
                      styles.portraitIconCircle,
                      !isPortraitFullBleed && isLight && styles.portraitPillLight,
                      (isSettingsFocused || focused) && [
                        styles.headerButtonFocused,
                        { borderColor: isPortraitFullBleed ? '#FFFFFF' : primary },
                      ],
                      pressed && { opacity: 0.78 },
                    ]}>
                    <Icon
                      source="cog-outline"
                      size={18}
                      color={
                        isPortraitFullBleed
                          ? '#FFFFFF'
                          : isLight
                            ? '#374151'
                            : '#e6edf3'
                      }
                    />
                  </Pressable>
                </View>
              </View>

              {(portraitSearchOpen || keyword.length > 0) && (
                <View style={styles.portraitSearchBarRow}>
                  <Pressable
                    focusable={true}
                    onPress={handleClosePortraitSearch}
                    accessibilityRole="button"
                    accessibilityLabel={t('Back')}
                    style={({ pressed, focused }: any) => [
                      styles.portraitSearchIconBtn,
                      isLight && styles.iconPillButtonLight,
                      (isBackFocused || focused) && [
                        styles.pillButtonFocused,
                        { borderColor: isLight ? primary : '#FFFFFF' },
                      ],
                      pressed && { opacity: 0.75 },
                    ]}>
                    <Icon
                      source="arrow-left"
                      size={18}
                      color={isLight ? '#374151' : '#FFFFFF'}
                    />
                  </Pressable>

                  <Pressable
                    focusable={false}
                    onPress={handleOpenSearch}
                    style={[
                      styles.searchBarButton,
                      styles.portraitSearchInputWrap,
                      isLight && styles.searchBarButtonLight,
                      (isSearchFocused || isSearchInputFocused) && [
                        styles.searchBarButtonFocused,
                        { borderColor: primary },
                      ],
                    ]}>
                    <Icon
                      source="magnify"
                      size={18}
                      color={
                        keyword || isSearchInputFocused
                          ? primary
                          : isLight
                            ? '#6B7280'
                            : '#8b949e'
                      }
                    />
                    <TextInput
                      ref={searchInputRef}
                      value={keyword}
                      onChangeText={handleSearchChange}
                      onFocus={() => setIsSearchInputFocused(true)}
                      onBlur={() => setIsSearchInputFocused(false)}
                      onSubmitEditing={() => Keyboard.dismiss()}
                      placeholder={t('Find games')}
                      placeholderTextColor={isLight ? '#6B7280' : '#8b949e'}
                      returnKeyType="search"
                      autoCorrect={false}
                      autoCapitalize="none"
                      selectionColor={primary}
                      style={[
                        styles.searchBarInput,
                        isLight
                          ? styles.searchBarTextActiveLight
                          : styles.searchBarTextActive,
                      ]}
                    />
                    {keyword.length > 0 && (
                      <Pressable
                        onPress={handleClearSearch}
                        accessibilityLabel={t('Clear', { defaultValue: 'Clear' })}
                        accessibilityRole="button"
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <Icon
                          source="close-circle"
                          size={18}
                          color={isLight ? '#6B7280' : '#8b949e'}
                        />
                      </Pressable>
                    )}
                  </Pressable>

                  <Pressable
                    focusable={true}
                    onPress={() => setShowSortModal(true)}
                    accessibilityLabel={sortLabel}
                    accessibilityRole="button"
                    style={({ pressed, focused }: any) => [
                      styles.portraitSearchIconBtn,
                      isLight && styles.iconPillButtonLight,
                      sortBy !== 'relevance' && {
                        borderColor: primary + '66',
                        backgroundColor: primary + '1A',
                      },
                      (isSortFocused || focused) && [
                        styles.pillButtonFocused,
                        { borderColor: isLight ? primary : '#FFFFFF' },
                      ],
                      pressed && { opacity: 0.75 },
                    ]}>
                    <Icon
                      source="sort-variant"
                      size={18}
                      color={
                        sortBy !== 'relevance'
                          ? primary
                          : isLight
                            ? '#374151'
                            : '#FFFFFF'
                      }
                    />
                  </Pressable>

                  {filterCategory === 'all' && (
                    <Pressable
                      focusable={true}
                      onPress={() => setShowFilterModal(true)}
                      accessibilityLabel={filterLabel}
                      accessibilityRole="button"
                      style={({ pressed, focused }: any) => [
                        styles.portraitSearchIconBtn,
                        isLight && styles.iconPillButtonLight,
                        (isFilterFocused || focused) && [
                          styles.pillButtonFocused,
                          { borderColor: isLight ? primary : '#FFFFFF' },
                        ],
                        pressed && { opacity: 0.75 },
                      ]}>
                      <Icon
                        source="filter-variant"
                        size={18}
                        color={isLight ? '#374151' : '#FFFFFF'}
                      />
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          ) : (
          <View
            pointerEvents={isLandscapeFullBleed ? 'box-none' : 'auto'}
            style={[
              styles.topHeader,
              isLargeScreen && styles.topHeaderLarge,
              isLandscape && styles.topHeaderLandscape,
              isLandscapeFullBleed
                ? styles.landscapeFloatingHeader
                : isLight && styles.topHeaderLight,
              {
                paddingLeft: isLandscape ? 14 : PADDING_H,
                paddingRight: PADDING_H,
                paddingTop: isLandscape
                  ? Math.max(layout.safeTop, 4)
                  : Math.max(layout.safeTop + 6, 14),
                paddingBottom: isLandscape ? 6 : 10,
              },
            ]}>
            {isLandscapeFullBleed && headerScrimMounted && (
              <Animated.View
                pointerEvents="none"
                renderToHardwareTextureAndroid={true}
                style={[
                  styles.portraitScrolledScrim,
                  { opacity: portraitHeaderScrimOpacity },
                ]}>
                <Svg width="100%" height="100%" pointerEvents="none">
                  <Defs>
                    <LinearGradient
                      id="landscapeHeaderTopScrim"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1">
                      <Stop
                        offset="0"
                        stopColor={isLight ? '#0C0F16' : '#080A10'}
                        stopOpacity={isLight ? '0.76' : '0.92'}
                      />
                      <Stop
                        offset="0.54"
                        stopColor={isLight ? '#0C0F16' : '#080A10'}
                        stopOpacity={isLight ? '0.48' : '0.72'}
                      />
                      <Stop
                        offset="0.82"
                        stopColor={isLight ? '#0C0F16' : '#080A10'}
                        stopOpacity={isLight ? '0.16' : '0.26'}
                      />
                      <Stop
                        offset="1"
                        stopColor={isLight ? '#0C0F16' : '#080A10'}
                        stopOpacity="0"
                      />
                    </LinearGradient>
                  </Defs>
                  <Rect
                    width="100%"
                    height="100%"
                    fill="url(#landscapeHeaderTopScrim)"
                  />
                </Svg>
              </Animated.View>
            )}
            <View
              style={[
                styles.headerMainRow,
                isLandscape && styles.headerMainRowLandscape,
              ]}>
              <View
                style={[
                  styles.profileRow,
                  isLandscape && styles.profileRowLandscape,
                ]}>
                {!layout.showSidebar &&
                  (gamerpic ? (
                    <Image
                      source={{ uri: gamerpic }}
                      style={[
                        styles.gamerpicImage,
                        isLight && styles.gamerpicImageLight,
                      ]}
                    />
                  ) : (
                    <XboxLogo
                      size={38}
                      color={
                        displayTier === 'Free'
                          ? isLight
                            ? '#6B7280'
                            : '#8b949e'
                          : primary
                      }
                    />
                  ))}
                <View
                  style={[
                    styles.profileInfo,
                    layout.showSidebar && styles.profileInfoLandscape,
                  ]}>
                  <Text
                    style={[
                      styles.gamertagText,
                      isLandscape && styles.gamertagTextLandscape,
                      isLight && !isLandscapeFullBleed && styles.gamertagTextLight,
                    ]}
                    numberOfLines={1}>
                    {gamertag}
                  </Text>
                  <Pressable
                    focusable={true}
                    onPress={() => {
                      setShowPlaytimeModal(true);
                      refreshLiveCloudPlaytime();
                    }}
                    hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                    style={({ pressed, focused }: any) => [
                      styles.profileMetaWrap,
                      isLandscape && styles.profileMetaWrapLandscape,
                      (isPlaytimeFocused || focused) && [
                        styles.playtimeFocusedRing,
                        { borderColor: primary },
                      ],
                      pressed && { opacity: 0.75 },
                    ]}>
                    <View
                      style={[
                        styles.subscriptionBadgeWrap,
                        isLandscape && styles.subscriptionBadgeWrapLandscape,
                        displayTier !== 'Free'
                          ? {
                            backgroundColor: tierBadgeMeta.tint + '1A',
                            borderColor: tierBadgeMeta.tint + '40',
                          }
                          : isLight
                            ? styles.subscriptionBadgeWrapFreeLight
                            : styles.subscriptionBadgeWrapFree,
                      ]}>
                      <View
                        style={[
                          styles.subscriptionDot,
                          displayTier !== 'Free'
                            ? { backgroundColor: tierBadgeMeta.tint }
                            : isLight
                              ? styles.subscriptionDotFreeLight
                              : styles.subscriptionDotFree,
                        ]}
                      />
                      <Text
                        style={[
                          styles.subscriptionBadge,
                          isLandscape && styles.subscriptionBadgeLandscape,
                          displayTier !== 'Free'
                            ? { color: tierBadgeMeta.tint }
                            : isLight
                              ? styles.subscriptionBadgeFreeLight
                              : styles.subscriptionBadgeFree,
                        ]}
                        numberOfLines={1}>
                        {tierBadgeMeta.tierLabel}
                      </Text>
                    </View>

                    {tierBadgeMeta.playtimeLabel && (
                      <View
                        style={[
                          styles.playtimeMetaRow,
                          isLandscape && styles.playtimeMetaRowLandscape,
                        ]}>
                        <Icon
                          source="clock-outline"
                          size={11}
                          color={
                            displayTier !== 'Free'
                              ? tierBadgeMeta.tint
                              : isLight
                                ? '#6B7280'
                                : '#8b949e'
                          }
                        />
                        <Text
                          style={[
                            styles.playtimeMetaText,
                            isLandscape && styles.playtimeMetaTextLandscape,
                            displayTier !== 'Free'
                              ? { color: tierBadgeMeta.tint }
                              : isLight
                                ? styles.subscriptionBadgeFreeLight
                                : styles.subscriptionBadgeFree,
                          ]}
                          numberOfLines={1}>
                          {tierBadgeMeta.playtimeLabel}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                </View>
              </View>

              {isLandscape && (
                <View style={styles.inlineLandscapeSearch}>
                  <View
                    style={[
                      styles.searchBarButton,
                      styles.searchBarButtonLandscape,
                      styles.searchBarButtonInline,
                      styles.searchGroupContainer,
                      isLandscapeFullBleed
                        ? styles.landscapeFloatingPill
                        : isLight && styles.searchBarButtonLight,
                      (isSearchFocused || isSearchInputFocused) && [
                        styles.searchBarButtonFocused,
                        { borderColor: primary },
                      ],
                    ]}>
                    <Pressable
                      focusable={false}
                      onPress={handleOpenSearch}
                      style={styles.searchGroupInputTap}>
                      <Icon
                        source="magnify"
                        size={16}
                        color={
                          keyword || isSearchInputFocused
                            ? primary
                            : isLandscapeFullBleed
                              ? '#C9D1D9'
                              : isLight
                                ? '#6B7280'
                                : '#8b949e'
                        }
                      />
                      <TextInput
                        ref={searchInputRef}
                        value={keyword}
                        onChangeText={handleSearchChange}
                        onFocus={() => setIsSearchInputFocused(true)}
                        onBlur={() => setIsSearchInputFocused(false)}
                        onSubmitEditing={() => Keyboard.dismiss()}
                        placeholder={t('Find games')}
                        placeholderTextColor={
                          isLandscapeFullBleed
                            ? '#A0A8B4'
                            : isLight
                              ? '#6B7280'
                              : '#8b949e'
                        }
                        returnKeyType="search"
                        autoCorrect={false}
                        autoCapitalize="none"
                        selectionColor={primary}
                        style={[
                          styles.searchBarInput,
                          styles.searchBarTextLandscape,
                          isLight && !isLandscapeFullBleed
                            ? styles.searchBarTextActiveLight
                            : styles.searchBarTextActive,
                        ]}
                      />
                      {keyword.length > 0 && (
                        <Pressable
                          onPress={handleClearSearch}
                          accessibilityLabel={t('Clear', { defaultValue: 'Clear' })}
                          accessibilityRole="button"
                          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}>
                          <Icon
                            source="close-circle"
                            size={16}
                            color={
                              isLandscapeFullBleed
                                ? '#C9D1D9'
                                : isLight
                                  ? '#6B7280'
                                  : '#8b949e'
                            }
                          />
                        </Pressable>
                      )}
                    </Pressable>

                    {filterCategory === 'all' && (
                      <View style={styles.searchGroupActions}>
                        <View
                          style={[
                            styles.searchGroupDivider,
                            isLight && !isLandscapeFullBleed && styles.searchGroupDividerLight,
                          ]}
                        />
                        <Pressable
                          focusable={true}
                          onPress={() => setShowSortModal(true)}
                          accessibilityLabel={sortLabel}
                          accessibilityRole="button"
                          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                          style={({ pressed, focused }: any) => [
                            styles.searchGroupIconBtn,
                            sortBy !== 'relevance' && {
                              backgroundColor: primary + '22',
                            },
                            (isSortFocused || focused) && [
                              styles.searchGroupIconBtnFocused,
                              { borderColor: primary },
                            ],
                            pressed && { opacity: 0.7 },
                          ]}>
                          <Icon
                            source="sort-variant"
                            size={16}
                            color={
                              sortBy !== 'relevance'
                                ? primary
                                : isLandscapeFullBleed
                                  ? '#E5E7EB'
                                  : isLight
                                    ? '#374151'
                                    : '#D1D5DB'
                            }
                          />
                        </Pressable>

                        <Pressable
                          focusable={true}
                          onPress={() => setShowFilterModal(true)}
                          accessibilityLabel={filterLabel}
                          accessibilityRole="button"
                          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                          style={({ pressed, focused }: any) => [
                            styles.searchGroupIconBtn,
                            filterCategory !== 'all' && {
                              backgroundColor: primary + '22',
                            },
                            (isFilterFocused || focused) && [
                              styles.searchGroupIconBtnFocused,
                              { borderColor: primary },
                            ],
                            pressed && { opacity: 0.7 },
                          ]}>
                          <Icon
                            source="filter-variant"
                            size={16}
                            color={
                              filterCategory !== 'all'
                                ? primary
                                : isLandscapeFullBleed
                                  ? '#E5E7EB'
                                  : isLight
                                    ? '#374151'
                                    : '#D1D5DB'
                            }
                          />
                        </Pressable>
                      </View>
                    )}
                  </View>
                </View>
              )}

              <View style={styles.headerRightActions}>
                <Pressable
                  focusable={true}
                  onPress={() => setShowRegionModal(true)}
                    style={({ pressed, focused }: any) => [
                      styles.serverButton,
                      isLandscape && styles.serverButtonLandscape,
                      isLandscapeFullBleed
                        ? styles.landscapeFloatingPill
                        : isLight && styles.serverButtonLight,
                      (isRegionFocused || focused) && [
                        styles.headerButtonFocused,
                        {
                          borderColor:
                            isLight && !isLandscapeFullBleed ? primary : '#FFFFFF',
                        },
                      ],
                      pressed &&
                        (isLight && !isLandscapeFullBleed
                          ? styles.serverButtonPressedLight
                          : styles.serverButtonPressed),
                    ]}>
                    <Text style={styles.serverFlag}>
                      {currentRegionInfo.flag}
                    </Text>
                    <Text
                      style={[
                        styles.serverCode,
                        isLight && !isLandscapeFullBleed && styles.serverCodeLight,
                      ]}>
                      {currentRegionInfo.code}
                    </Text>
                    <Icon
                      source="chevron-down"
                      size={14}
                      color={isLight && !isLandscapeFullBleed ? '#4B5563' : '#C9D1D9'}
                    />
                  </Pressable>
                {!isLandscape && (
                  <Pressable
                    focusable={true}
                    accessibilityRole="button"
                    accessibilityLabel={t('Settings')}
                    onPress={() => navigation.navigate('Settings')}
                    style={({ pressed, focused }: any) => [
                      styles.headerSettingsButton,
                      isLight && styles.serverButtonLight,
                      focused && [
                        styles.headerButtonFocused,
                        { borderColor: primary },
                      ],
                      pressed &&
                        (isLight
                          ? styles.serverButtonPressedLight
                          : styles.serverButtonPressed),
                    ]}>
                    <Icon
                      source="cog-outline"
                      size={18}
                      color={isLight ? '#374151' : '#e6edf3'}
                    />
                  </Pressable>
                )}
              </View>
            </View>

            {/* Landscape closes topHeader here */}
          </View>
          )}

          {/* Filter row or Category Navigation Bar */}
          {filterCategory !== 'all' ? (
            <View
              style={[
                styles.categoryHeaderBar,
                isLargeScreen && styles.categoryHeaderBarLarge,
                isLandscape && styles.categoryHeaderBarLandscape,
              ]}>
              <Pressable
                focusable={true}
                onPress={handleBackToHome}
                style={({ pressed, focused }: any) => [
                  styles.categoryBackButton,
                  {
                    backgroundColor: primary + '1A',
                    borderColor: primary + '40',
                  },
                  (isBackFocused || focused) && [
                    styles.categoryBackButtonFocused,
                    { borderColor: isLight ? primary : '#FFFFFF' },
                  ],
                  pressed && [
                    styles.categoryBackButtonPressed,
                    { backgroundColor: primary + '33' },
                  ],
                ]}>
                <Icon source="arrow-left" size={18} color={primary} />
                <Text style={[styles.categoryBackText, { color: primary }]}>
                  {t('Back')}
                </Text>
              </Pressable>

              <View style={styles.categoryTitleWrap}>
                <Text
                  style={[
                    styles.categoryTitleText,
                    isLight && styles.categoryTitleTextLight,
                  ]}
                  numberOfLines={1}>
                  {filterLabel}
                </Text>
                <Text
                  style={[
                    styles.categoryCountText,
                    isLight && styles.categoryCountTextLight,
                  ]}>
                  {`${filteredTitles.length} ${t('Game available')}`}
                </Text>
              </View>

              <Pressable
                focusable={true}
                onPress={() => setShowSortModal(true)}
                accessibilityLabel={t('Sort', { defaultValue: 'Sort' })}
                accessibilityRole="button"
                style={({ pressed, focused }: any) => [
                  styles.iconPillButton,
                  isLight && styles.iconPillButtonLight,
                  styles.categorySortIconBtn,
                  sortBy !== 'relevance' && [
                    styles.iconPillButtonActive,
                    {
                      borderColor: primary + '66',
                      backgroundColor: primary + '1A',
                    },
                  ],
                  (isSortFocused || focused) && [
                    styles.pillButtonFocused,
                    { borderColor: isLight ? primary : '#FFFFFF' },
                  ],
                  pressed &&
                  (isLight
                    ? styles.iconPillButtonPressedLight
                    : styles.iconPillButtonPressed),
                ]}>
                <Icon
                  source="sort-variant"
                  size={18}
                  color={
                    sortBy !== 'relevance'
                      ? primary
                      : isLight
                        ? '#374151'
                        : '#FFFFFF'
                  }
                />
              </Pressable>
            </View>
          ) : null}

          {/* Acceleration guide link */}
          {(currentLanguage === 'zh' || currentLanguage === 'zht') && (
            <Text
              variant="labelSmall"
              style={[styles.tutorialText, { color: primary }]}
              onPress={() => setShowTutorial(true)}>
              🚀 点击查看云游戏加速指引
            </Text>
          )}

          {/* Loading state for initial catalog */}
          {/* {loading && !filteredTitles.length && (
            <View style={[styles.emptyContainer, {paddingVertical: 60}]}>
              <ActivityIndicator size="large" color={primary} />
            </View>
          )} */}

          {/* Empty state */}
          {!loading && !filteredTitles.length && (
            <View style={styles.emptyContainer}>
              <Empty />
            </View>
          )}

          {/* Catalog grid */}
          {pagedTitles.length > 0 && (
            <FlatList
              ref={flatListRef}
              data={pagedTitles}
              key={numColumns}
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              onScroll={handleGridScroll}
              onLayout={e => {
                listViewportHeightRef.current = e.nativeEvent.layout.height;
              }}
              scrollEventThrottle={48}
              extraData={`${primary}_${isLight}_${isLandscape}_${isGamepadActive}_${shouldHidePlayButton}_${focusedSection === 'grid' ? focusedIndex : ''
                }_${currentPage}_${loadingMore}`}
              numColumns={numColumns}
              keyExtractor={itemKeyExtractor}
              columnWrapperStyle={[styles.columnWrapper, { gap: GAP }]}
              contentContainerStyle={[
                styles.gridContentContainer,
                isLargeScreen && styles.gridContentContainerLarge,
                {
                  paddingHorizontal: PADDING_H,
                  paddingTop: filterCategory !== 'all' ? 6 : 0,
                  paddingBottom:
                    layout.showBottomNav
                      ? layout.bottomNavHeight +
                        layout.safeBottom +
                        (isGamepadActive ? 36 : 24)
                      : isGamepadActive || Platform.isTV
                        ? 68
                        : Math.max(layout.safeBottom, 24),
                },
              ]}
              ListHeaderComponent={carouselsHeader}
              renderItem={renderGridItem}
              initialNumToRender={
                filterCategory === 'all' && !keyword
                  ? 1
                  : Platform.isTV
                    ? 4
                    : isLandscape
                      ? 3
                      : 2
              }
              maxToRenderPerBatch={2}
              updateCellsBatchingPeriod={40}
              windowSize={3}
              removeClippedSubviews={Platform.OS === 'android'}
              onScrollToIndexFailed={info => {
                try {
                  const offset =
                    (info as any).offset ?? info.index * (cardHeight + 10);
                  flatListRef.current?.scrollToOffset({
                    offset,
                    animated: true,
                  });
                } catch (e) { }
              }}
              ListFooterComponent={renderListFooter}
            />
          )}
          </View>
          {layout.showBottomNav && (
            <CloudBottomNav
              layout={layout}
              activeKey={activeNavKey}
              onSelect={handleNavSelect}
              onSearchPress={handleTogglePortraitSearch}
              isSearchFocused={isSearchFocused}
              isSearchActive={portraitSearchOpen || keyword.length > 0}
              accentColor={primary}
              showNavHints={isGamepadActive || Platform.isTV}
              footerHints={gamepadHints}
            />
          )}
        </View>
      )}

      {/* Limited view state */}
      {isLimited && (
        <View style={styles.limitedContainer}>
          <Text style={styles.tips} variant="bodyLarge">
            {t('NoXGP')}
          </Text>
        </View>
      )}

      {/* Modals */}
      <RegionSelectModal
        visible={showRegionModal}
        onDismiss={() => setShowRegionModal(false)}
        availableRegions={availableRegions}
        currentRegionName={currentRegionName}
        onSelectRegion={handleSelectRegion}
        screenHeight={screenHeight}
        t={t}
        isGamepadActive={isGamepadActive}
      />

      <SortOptionModal
        visible={showSortModal}
        onDismiss={() => setShowSortModal(false)}
        sortBy={sortBy}
        onSelectSort={optKey => {
          setSortBy(optKey);
          setShowSortModal(false);
          setCurrentPage(1);
        }}
        t={t}
        isGamepadActive={isGamepadActive}
      />

      <FilterOptionModal
        visible={showFilterModal}
        onDismiss={() => setShowFilterModal(false)}
        filterCategory={filterCategory}
        showFreeWithAds={showFreeWithAds}
        hideUbisoft={isFreeTier}
        onSelectFilter={optKey => {
          setFilterCategory(optKey);
          setShowFilterModal(false);
          setCurrentPage(1);
        }}
        t={t}
        isGamepadActive={isGamepadActive}
      />

      <UsbWarningModal
        visible={showUsbWarnModal}
        onDismiss={() => setShowUsbWarnModal(false)}
        onConfirm={() => {
          setShowUsbWarnModal(false);
          if (pendingLaunchTitle) {
            executeLaunchStream(pendingLaunchTitle);
          }
        }}
        t={t}
      />

      <TutorialModal
        visible={showTutorial}
        onDismiss={() => setShowTutorial(false)}
      />

      <Portal>
        <Modal
          visible={showMoreModal}
          onDismiss={() => setShowMoreModal(false)}
          contentContainerStyle={[
            styles.modalCard,
            isLight && styles.modalCardLight,
            {
              width: Math.min(screenWidth - 40, 360),
              alignSelf: 'center',
              paddingVertical: 10,
              paddingHorizontal: 8,
            },
          ]}>
          {[
            {
              key: 'search',
              icon: 'magnify',
              label: t('Search', { defaultValue: 'Search' }),
              onPress: () => {
                setShowMoreModal(false);
                handleOpenSearch();
              },
            },
            {
              key: 'friends',
              icon: 'account-group-outline',
              label: t('Friends', { defaultValue: 'Friends' }),
              onPress: () => {
                setShowMoreModal(false);
                navigation.navigate('Friends');
              },
            },
            {
              key: 'achievements',
              icon: 'trophy-outline',
              label: t('Achivements', { defaultValue: 'Achievements' }),
              onPress: () => {
                setShowMoreModal(false);
                navigation.navigate('Achivements');
              },
            },
            {
              key: 'history',
              icon: 'history',
              label: t('HistoryTitle', { defaultValue: 'History' }),
              onPress: () => {
                setShowMoreModal(false);
                navigation.navigate('History');
              },
            },
            {
              key: 'settings',
              icon: 'cog-outline',
              label: t('Settings', { defaultValue: 'Settings' }),
              onPress: () => {
                setShowMoreModal(false);
                navigation.navigate('Settings');
              },
            },
          ].map((action, idx) => (
            <Pressable
              key={action.key}
              focusable={true}
              onPress={action.onPress}
              style={({ pressed, focused }: any) => [
                styles.modalOption,
                (focused || (isGamepadActive && moreFocusedIndex === idx)) && [
                  styles.modalOptionFocused,
                  { borderColor: primary },
                ],
                pressed && styles.modalOptionPressed,
              ]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Icon
                  source={action.icon}
                  size={20}
                  color={isLight ? '#374151' : CLOUD_PALETTE.textPrimary}
                />
                <Text
                  style={[
                    styles.modalOptionText,
                    isLight && styles.modalOptionTextLight,
                  ]}>
                  {action.label}
                </Text>
              </View>
              <Icon
                source="chevron-right"
                size={18}
                color={isLight ? '#9CA3AF' : CLOUD_PALETTE.textSecondary}
              />
            </Pressable>
          ))}
        </Modal>
      </Portal>

      <CloudPlaytimeModal
        visible={showPlaytimeModal}
        displayTier={normalizeCloudTier(displayTier)}
        snapshot={cloudPlaytimeSnapshot}
        loading={cloudPlaytimeLoading}
        error={cloudPlaytimeError}
        onRefresh={refreshLiveCloudPlaytime}
        onDismiss={() => setShowPlaytimeModal(false)}
      />

      <SessionReportModal
        visible={!!sessionReport}
        report={sessionReport}
        onDismiss={handleDismissReport}
        onDone={handleDoneReport}
      />

      <GamepadFooterHints
        visible={!layout.showBottomNav && (isGamepadActive || Platform.isTV)}
        hints={gamepadHints}
        leftOffset={
          layout.showSidebar ? layout.sidebarWidth + layout.safeLeft : 0
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  shellRow: {
    flex: 1,
    flexDirection: 'row',
    minWidth: 0,
  },
  shellCol: {
    flex: 1,
    flexDirection: 'column',
    minWidth: 0,
  },
  mainContainer: {
    flex: 1,
    minWidth: 0,
  },
  limitedContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  tips: {
    textAlign: 'center',
    lineHeight: 30,
    color: '#8b949e',
  },
  topHeader: {
    paddingHorizontal: 14,
    paddingTop:
      Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 6 : 14,
    paddingBottom: 10,
  },
  topHeaderLarge: {
    paddingHorizontal: 20,
    paddingTop:
      Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 6 : 16,
    paddingBottom: 12,
  },
  topHeaderLandscape: {
    paddingHorizontal: 20,
    paddingTop:
      Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 4 : 10,
    paddingBottom: 6,
  },
  topHeaderLight: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(17, 24, 39, 0.09)',
  },
  headerMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerMainRowLandscape: {
    marginBottom: 0,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
    minWidth: 0,
  },
  profileRowLandscape: {
    flex: 0,
    flexShrink: 1,
    maxWidth: 260,
    marginRight: 10,
  },
  inlineLandscapeSearch: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginRight: 10,
  },
  searchBarButtonInline: {
    height: 36,
    borderRadius: 10,
    paddingHorizontal: 0,
    paddingLeft: 12,
    paddingRight: 4,
    maxWidth: 420,
  },
  searchGroupContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchGroupInputTap: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  searchBarInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    paddingVertical: 0,
    margin: 0,
  },
  searchGroupInputFocused: {
    opacity: 1,
  },
  searchGroupActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  searchGroupDivider: {
    width: 1,
    height: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    marginRight: 4,
  },
  searchGroupDividerLight: {
    backgroundColor: 'rgba(17, 24, 39, 0.12)',
  },
  searchGroupIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  searchGroupIconBtnFocused: {
    borderWidth: 1.5,
  },
  profileInfoLandscape: {
    marginLeft: 0,
  },
  gamerpicImage: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    backgroundColor: '#161922',
  },
  gamerpicImageLandscape: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  gamerpicImageLight: {
    borderColor: 'rgba(0, 0, 0, 0.12)',
  },
  headerButtonFocused: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    transform: [{ scale: 1.02 }],
  },
  searchBarButtonFocused: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    transform: [{ scale: 1.01 }],
  },
  pillButtonFocused: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    transform: [{ scale: 1.02 }],
  },
  categoryBackButtonFocused: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    transform: [{ scale: 1.02 }],
  },
  showAllHeaderButtonFocused: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    transform: [{ scale: 1.02 }],
  },
  showAllCardFocused: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    transform: [{ scale: 1.02 }],
  },
  modalOptionFocused: {
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    transform: [{ scale: 1.02 }],
  },
  modalOptionPressed: {
    opacity: 0.8,
  },
  profileInfo: {
    marginLeft: 12,
    justifyContent: 'center',
    flexShrink: 1,
  },
  gamertagText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  gamertagTextLandscape: {
    fontSize: 15,
  },
  gamertagTextLight: {
    color: '#111827',
  },
  subscriptionBadgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  subscriptionBadgeWrapLandscape: {
    paddingVertical: 1,
    paddingHorizontal: 5,
  },
  profileMetaWrap: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 3,
    marginTop: 3,
  },
  profileMetaWrapLandscape: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  playtimeFocusedRing: {
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  playtimeMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  playtimeMetaRowLandscape: {
    gap: 3,
  },
  playtimeMetaText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  playtimeMetaTextLandscape: {
    fontSize: 10,
  },
  subscriptionDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#A0A5AE',
    marginRight: 5,
  },
  subscriptionBadge: {
    color: '#F5F5F5',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  subscriptionBadgeLandscape: {
    fontSize: 10,
  },
  gamerpicImageFree: {
    borderColor: '#8b949e',
  },
  subscriptionBadgeWrapFree: {
    backgroundColor: 'rgba(139, 148, 158, 0.12)',
    borderColor: 'rgba(139, 148, 158, 0.25)',
  },
  subscriptionBadgeWrapFreeLight: {
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderColor: 'rgba(0, 0, 0, 0.1)',
  },
  subscriptionDotFree: {
    backgroundColor: '#8b949e',
  },
  subscriptionDotFreeLight: {
    backgroundColor: '#6B7280',
  },
  subscriptionBadgeFree: {
    color: '#8b949e',
  },
  subscriptionBadgeFreeLight: {
    color: '#6B7280',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerSettingsButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  serverButton: {
    flexDirection: 'row',
    alignItems: 'center',
    transform: [{ scale: 1 }],
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 10,
    height: 34,
    paddingHorizontal: 10,
    overflow: 'hidden',
  },
  serverButtonLandscape: {
    height: 32,
    borderRadius: 8,
    paddingHorizontal: 8,
  },
  serverButtonLight: {
    backgroundColor: '#F1F3F6',
    borderColor: 'rgba(17, 24, 39, 0.12)',
  },
  serverButtonPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    transform: [{ scale: 0.96 }],
  },
  serverButtonPressedLight: {
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
    transform: [{ scale: 0.96 }],
  },
  settingsIconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    transform: [{ scale: 1 }],
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  settingsIconButtonLandscape: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  settingsIconButtonLight: {
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderColor: 'rgba(0, 0, 0, 0.12)',
  },
  settingsIconButtonPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    transform: [{ scale: 0.94 }],
  },
  settingsIconButtonPressedLight: {
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
    transform: [{ scale: 0.94 }],
  },
  serverFlag: {
    fontSize: 14,
    marginRight: 4,
  },
  serverCode: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    marginRight: 2,
  },
  serverCodeLight: {
    color: '#111827',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  searchRowLandscape: {
    marginTop: 6,
  },
  searchBarButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    transform: [{ scale: 1 }],
    backgroundColor: '#161b26',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    height: 44,
    paddingHorizontal: 16,
    marginTop: 12,
    overflow: 'hidden',
  },
  searchBarButtonLandscape: {
    marginTop: 0,
    height: 36,
    borderRadius: 10,
    paddingHorizontal: 12,
    flex: 1,
  },
  searchBarButtonLight: {
    backgroundColor: '#F1F3F6',
    borderColor: 'rgba(17, 24, 39, 0.12)',
  },
  searchBarButtonPressed: {
    backgroundColor: '#1e2535',
    borderColor: 'rgba(255, 255, 255, 0.25)',
    transform: [{ scale: 0.985 }],
  },
  searchBarButtonPressedLight: {
    backgroundColor: '#E5E7EB',
    borderColor: 'rgba(17, 24, 39, 0.18)',
    transform: [{ scale: 0.985 }],
  },
  searchBarText: {
    color: '#8b949e',
    fontSize: 14,
    fontWeight: '500',
    marginLeft: 10,
    flex: 1,
  },
  searchBarTextLandscape: {
    fontSize: 13,
  },
  searchBarTextLight: {
    color: '#6B7280',
  },
  searchBarTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  searchBarTextActiveLight: {
    color: '#111827',
  },
  landscapeControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
    gap: 8,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  filterRowLarge: {
    paddingHorizontal: 20,
  },
  categoryHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
    justifyContent: 'space-between',
  },
  categoryHeaderBarLarge: {
    paddingHorizontal: 20,
  },
  categoryHeaderBarLandscape: {
    paddingBottom: 6,
    paddingHorizontal: 20,
  },
  categoryBackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    transform: [{ scale: 1 }],
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 10,
    height: 34,
    paddingHorizontal: 10,
    marginRight: 10,
    flexShrink: 0,
    overflow: 'hidden',
  },
  categoryBackButtonPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    transform: [{ scale: 0.96 }],
  },
  categoryBackText: {
    color: '#F5F5F5',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  categoryTitleWrap: {
    flex: 1,
    justifyContent: 'center',
    marginRight: 8,
  },
  categoryTitleText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  categoryTitleTextLight: {
    color: '#111827',
  },
  categoryCountText: {
    color: '#8b949e',
    fontSize: 11,
    marginTop: 1,
  },
  categoryCountTextLight: {
    color: '#6B7280',
  },
  categorySortIconBtn: {
    marginRight: 0,
    flexShrink: 0,
  },
  iconPillButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    transform: [{ scale: 1 }],
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginRight: 8,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  iconPillButtonLight: {
    backgroundColor: '#FFFFFF',
    borderColor: 'rgba(17, 24, 39, 0.12)',
    elevation: 0,
  },
  iconPillButtonPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    transform: [{ scale: 0.94 }],
  },
  iconPillButtonPressedLight: {
    backgroundColor: '#F3F4F6',
    transform: [{ scale: 0.94 }],
  },
  iconPillButtonActive: {
    borderColor: 'rgba(255, 255, 255, 0.28)',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  countPill: {
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  countPillLight: {
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(17, 24, 39, 0.10)',
  },
  countText: {
    color: '#8b949e',
    fontSize: 12,
    fontWeight: '500',
  },
  countTextLight: {
    color: '#6B7280',
  },
  carouselsContainer: {
    paddingBottom: 6,
  },
  carouselSection: {
    marginBottom: 22,
  },
  carouselSectionLandscape: {
    marginBottom: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  sectionHeaderRowLandscape: {
    marginBottom: 6,
  },
  sectionTitleCol: {
    flex: 1,
    justifyContent: 'center',
    marginRight: 8,
    minWidth: 0,
  },
  sectionTitleRowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionAccentBar: {
    width: 3.5,
    height: 18,
    borderRadius: 2,
  },
  sectionTitleTv: {
    fontSize: 19,
  },
  sectionSubtitle: {
    fontSize: 12,
    fontWeight: '400',
    color: '#8b949e',
    marginTop: 2,
  },
  sectionSubtitleLight: {
    color: '#6B7280',
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  sectionTitleLandscape: {
    fontSize: 14,
  },
  sectionTitleLight: {
    color: '#111827',
  },
  showAllHeaderButton: {
    flexDirection: 'row',
    alignItems: 'center',
    transform: [{ scale: 1 }],
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    flexShrink: 0,
    overflow: 'hidden',
  },
  showAllHeaderButtonPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    transform: [{ scale: 0.96 }],
  },
  showAllHeaderText: {
    color: '#F5F5F5',
    fontSize: 11,
    fontWeight: '600',
    marginRight: 2,
  },
  showAllCard: {
    borderRadius: 10,
    transform: [{ scale: 1 }],
    backgroundColor: '#161922',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
    marginRight: 10,
    overflow: 'hidden',
  },
  showAllCardLight: {
    backgroundColor: '#FFFFFF',
    elevation: 1,
  },
  showAllCardPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderColor: 'rgba(255, 255, 255, 0.35)',
    transform: [{ scale: 0.97 }],
  },
  showAllIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  showAllCardTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 4,
  },
  showAllCardTitleLight: {
    color: '#111827',
  },
  showAllCardSubtitle: {
    color: '#A0A5AE',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  horizontalListWrap: {
    marginHorizontal: -14,
  },
  horizontalListWrapLandscape: {
    marginHorizontal: -20,
  },
  horizontalListContent: {
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  horizontalListContentLandscape: {
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  horizontalCardMargin: {
    marginRight: 10,
  },
  catalogDividerHeader: {
    marginTop: 10,
    marginBottom: 8,
  },
  catalogSectionTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    marginHorizontal: 0,
    letterSpacing: 0.2,
  },
  catalogSectionTitleLight: {
    color: '#111827',
  },
  gridContentContainer: {
    paddingHorizontal: 14,
    paddingBottom: 36,
  },
  gridContentContainerLarge: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  columnWrapper: {
    justifyContent: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  footerWrap: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  loadMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    borderWidth: 1,
    marginVertical: 18,
    alignSelf: 'center',
    minWidth: 200,
  },
  loadMoreButtonLight: {
    backgroundColor: 'rgba(0, 0, 0, 0.04)',
  },
  loadMoreButtonFocused: {
    borderColor: '#FFFFFF',
    borderWidth: 2,
    transform: [{ scale: 1.04 }],
    elevation: 6,
  },
  loadMoreContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreText: {
    fontSize: 14,
    fontWeight: 'bold',
    marginLeft: 6,
    marginRight: 6,
  },
  loadMoreCountText: {
    fontSize: 12,
    fontWeight: '500',
  },
  allLoadedText: {
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 16,
    fontWeight: '500',
  },
  loadingIndicator: {
    paddingVertical: 14,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tutorialText: {
    textAlign: 'center',
    color: '#A0A5AE',
    paddingBottom: 8,
  },
  dialogContainer: {
    marginHorizontal: '8%',
  },
  dialogContainerLandscape: {
    marginHorizontal: 'auto',
    maxWidth: 480,
    width: '90%',
    alignSelf: 'center',
  },
  modalCard: {
    backgroundColor: '#161922',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
  },
  modalCardLight: {
    backgroundColor: '#FFFFFF',
    borderColor: 'rgba(0, 0, 0, 0.1)',
  },
  modalTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  modalTitleLight: {
    color: '#111827',
  },
  modalScrollContent: {
    paddingHorizontal: 12,
    paddingBottom: 16,
  },
  filterModalScrollContent: {
    paddingBottom: 4,
  },
  regionModalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    transform: [{ scale: 1 }],
    paddingVertical: 10,
    paddingHorizontal: 12,
    minHeight: 52,
    borderRadius: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  regionModalOptionLight: {
    borderBottomColor: 'rgba(0, 0, 0, 0.06)',
  },
  regionOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  modalRegionFlag: {
    fontSize: 22,
    marginRight: 12,
  },
  modalRegionInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  modalOptionTitle: {
    color: '#E0E0E0',
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 18,
  },
  modalOptionTitleLight: {
    color: '#111827',
  },
  modalRegionCode: {
    color: '#8b949e',
    fontSize: 11,
    marginTop: 2,
    lineHeight: 14,
  },
  modalRegionCodeLight: {
    color: '#6B7280',
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    transform: [{ scale: 1 }],
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  modalOptionActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  modalOptionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
  },
  modalOptionTextLight: {
    color: '#111827',
  },
  modalOptionTextActive: {
    color: '#F5F5F5',
    fontWeight: '700',
  },
  usbWarningText: {
    color: '#ffffff',
    marginBottom: 10,
    lineHeight: 20,
  },
  usbWarningTextLight: {
    color: '#111827',
  },
  tutorialModalContainer: {
    marginLeft: '8%',
    marginRight: '8%',
  },
  tutorialModalContainerLandscape: {
    marginHorizontal: 'auto',
    maxWidth: 520,
    width: '90%',
    alignSelf: 'center',
  },
  tutorialLeadText: {
    color: '#ffffff',
  },
  tutorialLeadTextLight: {
    color: '#111827',
  },
  tutorialStepText: {
    marginTop: 8,
    color: '#dddddd',
  },
  tutorialStepTextLight: {
    color: '#374151',
  },
  portraitFloatingHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 15,
    paddingBottom: 6,
  },
  landscapeFloatingHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 15,
    backgroundColor: 'transparent',
  },
  landscapeFloatingPill: {
    backgroundColor: 'rgba(10, 12, 18, 0.50)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  portraitScrolledScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: -26,
  },
  portraitCompactHeader: {
    paddingBottom: 8,
  },
  portraitHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  portraitProfilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 4,
    paddingRight: 11,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: '58%',
    backgroundColor: 'rgba(10, 12, 18, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  portraitPillLight: {
    backgroundColor: '#FFFFFF',
    borderColor: 'rgba(17, 24, 39, 0.12)',
  },
  portraitAvatarRing: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#161922',
  },
  portraitAvatarImg: {
    width: 25,
    height: 25,
    borderRadius: 12.5,
  },
  portraitGamertag: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  portraitActionPill: {
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(10, 12, 18, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  portraitRegionFlag: {
    fontSize: 13,
  },
  portraitRegionCode: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  portraitIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(10, 12, 18, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  portraitSearchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  portraitSearchInputWrap: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 12,
  },
  portraitSearchIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  portraitUtilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 8,
    zIndex: 2,
  },
  portraitUtilityButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  portraitUtilityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  portraitUtilityText: {
    color: '#E5E7EB',
    fontSize: 12,
    fontWeight: '600',
  },
  portraitUtilityCount: {
    color: '#8b949e',
    fontSize: 11.5,
    fontWeight: '500',
  },
});

export default CloudScreen;
