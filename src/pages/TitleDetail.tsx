import React from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  Image,
  InteractionManager,
  NativeModules,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  ToastAndroid,
  View,
  useWindowDimensions,
} from 'react-native';
import {WebView} from 'react-native-webview';
import Svg, {Defs, LinearGradient, Rect, Stop} from 'react-native-svg';
import {
  Button,
  Card,
  HelperText,
  Icon,
  IconButton,
  Modal,
  Portal,
  Text,
  useTheme,
} from 'react-native-paper';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useDispatch, useSelector} from 'react-redux';
import {useTranslation} from 'react-i18next';
import {useIsFocused} from '@react-navigation/native';
import {enableSystemRotationSuggestions} from '../utils/orientation';

import Spinner from '../components/Spinner';
import PrimaryPlayButton from '../components/TitleDetail/PrimaryPlayButton';
import CloudInfoStrip from '../components/TitleDetail/CloudInfoStrip';
import ScreenshotGallery from '../components/TitleDetail/ScreenshotGallery';
import {
  StoreEnrichedMedia,
  extractTitleMedia,
  fetchStoreMedia,
  getCachedStoreMedia,
  normalizeImageUrl,
  withStoreImageWidth,
} from '../components/TitleDetail/titleDetailMedia';
import WebApi from '../web';
import {getSettings} from '../store/settingStore';
import {getStarTitles, saveStarTitles} from '../store/xcloudStore';
import {
  findTitleByProductId,
  getTitleProductId,
  getTitleStreamingId,
  saveTitleShortcutSnapshot,
} from '../store/shortcutStore';
import {
  useGamepadActiveState,
  useGamepadNavigation,
} from '../utils/useGamepadNavigation';
import {debugFactory} from '../utils/debug';
import {storage} from '../store/mmkv';
import {
  getCachedAccountTier,
  getServerCloudPlaytimeSnapshot,
  isFreeWithAdsTitle,
  normalizeCloudTier,
} from '../utils/xcloud';

let cachedGames: Record<string, any> | null = null;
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

const {UsbRumbleManager, FullScreenManager, ShortcutManager} = NativeModules;

const log = debugFactory('TitleDetailScreen');

const warnTitles: any = [];
const webviewTitles: any = [];

const PALETTE = {
  bg: '#101218',
  bgSecondary: '#171B22',
  cardBg: '#1D232C',
  greenPrimary: '#39D353',
  greenSecondary: '#20A85A',
  textPrimary: '#F5F5F5',
  textSecondary: '#A0A5AE',
  border: 'rgba(255, 255, 255, 0.12)',
};

const STORE_GAMEPAD_INJECTED_JS = `
(function() {
  if (!document.getElementById('__gamepad_nav_styles')) {
    var style = document.createElement('style');
    style.id = '__gamepad_nav_styles';
    style.innerHTML = [
      '.xs-gamepad-active {',
      '  outline: 3px solid #107C10 !important;',
      '  outline-offset: 3px !important;',
      '  box-shadow: 0 0 12px rgba(16, 124, 16, 0.8) !important;',
      '  border-radius: 4px !important;',
      '}'
    ].join('\\n');
    document.head.appendChild(style);
  }

  var focusedEl = null;

  function getFocusables() {
    var selectors = 'button, a[href], [role="button"], input, select, [tabindex="0"]';
    var all = Array.from(document.querySelectorAll(selectors));
    return all.filter(function(el) {
      if (el.disabled || el.getAttribute('tabindex') === '-1') return false;
      var rect = el.getBoundingClientRect();
      return rect.width > 20 && rect.height > 15;
    });
  }

  function applyFocus(el) {
    if (focusedEl) {
      focusedEl.classList.remove('xs-gamepad-active');
    }
    focusedEl = el;
    if (el) {
      el.classList.add('xs-gamepad-active');
      if (typeof el.focus === 'function') {
        el.focus({ preventScroll: true });
      }
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  window.__gamepadNav = function(action) {
    if (action === 'select') {
      var target = focusedEl || document.activeElement;
      if (target && typeof target.click === 'function') {
        target.click();
      }
      return;
    }

    if (action === 'up' || action === 'down') {
      var items = getFocusables();
      if (items.length === 0) {
        window.scrollBy({ top: action === 'down' ? 260 : -260, behavior: 'smooth' });
        return;
      }

      var currIdx = focusedEl ? items.indexOf(focusedEl) : -1;
      if (action === 'down') {
        if (currIdx >= 0 && currIdx < items.length - 1) {
          applyFocus(items[currIdx + 1]);
        } else if (currIdx === items.length - 1) {
          window.scrollBy({ top: 260, behavior: 'smooth' });
        } else {
          var primaryBtn = items.find(function(i) {
            var text = (i.innerText || '').toLowerCase();
            return text.includes('beli') || text.includes('buy') || text.includes('get');
          }) || items[0];
          applyFocus(primaryBtn);
        }
      } else {
        if (currIdx > 0) {
          applyFocus(items[currIdx - 1]);
        } else if (currIdx === 0) {
          window.scrollBy({ top: -260, behavior: 'smooth' });
        } else {
          applyFocus(items[0]);
        }
      }
      return;
    }

    if (action === 'left' || action === 'right') {
      window.scrollBy({ left: action === 'right' ? 120 : -120, behavior: 'smooth' });
    }
  };

  setTimeout(function() {
    var items = getFocusables();
    var primaryBtn = items.find(function(i) {
      var text = (i.innerText || '').toLowerCase();
      return text.includes('beli') || text.includes('buy') || text.includes('get');
    });
    if (primaryBtn) {
      applyFocus(primaryBtn);
    }
  }, 1000);
})();
true;
`;

function formatPlaytime(minutes: number): string {
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean;
  if (full.length !== 6) {
    return `rgba(57, 211, 83, ${alpha})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(57, 211, 83, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function TitleDetail({navigation, route}: any) {
  const {t} = useTranslation();
  const theme = useTheme();
  const isLight = !theme.dark;
  const primaryColor = theme.colors.primary || PALETTE.greenPrimary;
  const onPrimaryColor = theme.colors.onPrimary || '#FFFFFF';
  const ui = React.useMemo(
    () =>
      isLight
        ? {
            bg: '#F1F3F6',
            bgSecondary: '#FFFFFF',
            cardBg: '#E7EBF0',
            headerBtnBg: 'rgba(255, 255, 255, 0.88)',
            textPrimary: '#111827',
            textSecondary: '#4B5563',
            border: 'rgba(17, 24, 39, 0.10)',
            scrimColor: '#F1F3F6',
            backdropOpacity: 0.32,
          }
        : {
            bg: PALETTE.bg,
            bgSecondary: PALETTE.bgSecondary,
            cardBg: PALETTE.cardBg,
            headerBtnBg: 'rgba(29, 35, 44, 0.78)',
            textPrimary: PALETTE.textPrimary,
            textSecondary: PALETTE.textSecondary,
            border: PALETTE.border,
            scrimColor: '#101218',
            backdropOpacity: 0.62,
          },
    [isLight],
  );
  const insets = useSafeAreaInsets();
  const {width: screenWidth, height: screenHeight} = useWindowDimensions();
  const dispatch = useDispatch();
  const authentication = useSelector((state: any) => state.authentication);
  const webToken = useSelector((state: any) => state.webToken);

  const initialTitleItem = React.useMemo(() => {
    if (route.params?.titleItem) {
      return route.params.titleItem;
    }
    if (route.params?.productId) {
      return findTitleByProductId(route.params.productId) || null;
    }
    return null;
  }, [route.params?.titleItem, route.params?.productId]);

  const [titleItem, setTitleItem] = React.useState<any>(() => initialTitleItem);
  const [settings, setSettings] = React.useState<any>(() => getSettings());
  const [starTitles, setStarTitles] = React.useState<any>(() =>
    Array.isArray(route.params?.starTitles)
      ? route.params.starTitles
      : getStarTitles(),
  );
  const [shortcutLoadFailed, setShortcutLoadFailed] = React.useState<boolean>(
    () => Boolean(!initialTitleItem && route.params?.productId),
  );
  const [playtimeMinutes, setPlaytimeMinutes] = React.useState<number | null>(
    null,
  );
  const [startingGame, setStartingGame] = React.useState(false);
  const [showDescModal, setShowDescModal] = React.useState(false);
  const descScrollRef = React.useRef<ScrollView>(null);
  const descScrollYRef = React.useRef(0);
  const [reduceMotion, setReduceMotion] = React.useState(false);
  const [publisherLogoFailed, setPublisherLogoFailed] = React.useState(false);
  const [storeMedia, setStoreMedia] = React.useState<StoreEnrichedMedia | null>(
    () => getCachedStoreMedia(getTitleProductId(initialTitleItem)),
  );
  const [showHeavyMedia, setShowHeavyMedia] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    const task = InteractionManager.runAfterInteractions(() => {
      if (active) {
        setShowHeavyMedia(true);
      }
    });
    return () => {
      active = false;
      task.cancel();
    };
  }, []);

  const [showUsbWarnModal, setShowUsbWarnShowModal] = React.useState(false);
  const [focusedBtn, setFocusedBtn] = React.useState<
    'back' | 'description' | 'start' | 'star' | 'shortcut' | 'buy' | 'screenshots'
  >('start');
  const [focusedScreenshotIdx, setFocusedScreenshotIdx] = React.useState(0);
  const [openScreenshotReq, setOpenScreenshotReq] = React.useState<{
    index: number;
    token: number;
  } | null>(null);
  const [isGamepadActive] = useGamepadActiveState();
  const gamepadFocusVisible = isGamepadActive || Platform.isTV;
  const scrollViewRef = React.useRef<ScrollView>(null);
  const screenshotsOffsetRef = React.useRef(0);
  const [showStoreModal, setShowStoreModal] = React.useState(false);
  const [showPurchaseNotice, setShowPurchaseNotice] = React.useState(false);
  const [storeUrl, setStoreUrl] = React.useState('');
  const [storeCanGoBack, setStoreCanGoBack] = React.useState(false);
  const storeWebViewRef = React.useRef<any>(null);
  const lastStoreBackRef = React.useRef(0);

  const fadeAnim = React.useRef(new Animated.Value(1)).current;
  const starScaleAnim = React.useRef(new Animated.Value(1)).current;

  const isScreenFocused = useIsFocused();

  React.useEffect(() => {
    if (!Platform.isTV && isScreenFocused) {
      enableSystemRotationSuggestions();
    }
  }, [isScreenFocused]);

  const isLandscape = screenWidth > screenHeight;
  const isCompactHeight = isLandscape && screenHeight < 500;
  const isNarrowPortrait = !isLandscape && screenWidth < 350;
  const isTabletOrDesktop = screenWidth >= 900;

  const canAddTitleShortcut =
    Platform.OS === 'android' &&
    !Platform.isTV &&
    !!ShortcutManager?.addTitleShortcut;

  React.useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => setReduceMotion(!!enabled))
      .catch(() => {});
  }, []);

  React.useEffect(() => {
    if (!titleItem) {
      return;
    }
    fadeAnim.setValue(1);
  }, [titleItem, fadeAnim]);

  React.useEffect(() => {
    let isMounted = true;
    const xboxTitleId =
      titleItem?.XboxTitleId ||
      titleItem?.xboxTitleId ||
      titleItem?.details?.xboxTitleId ||
      storeMedia?.xboxTitleId;
    if (!webToken?.data?.Token || !xboxTitleId) {
      setPlaytimeMinutes(null);
      return;
    }
    setPlaytimeMinutes(null);
    const interactionTask = InteractionManager.runAfterInteractions(() => {
      if (!isMounted) {
        return;
      }
      try {
        const webApi = new WebApi(webToken);
        webApi
          .getTitlePlaytime(xboxTitleId)
          .then(minutes => {
            if (isMounted) {
              setPlaytimeMinutes(minutes);
            }
          })
          .catch(() => {});
      } catch {}
    });
    return () => {
      isMounted = false;
      interactionTask.cancel();
    };
  }, [webToken, titleItem, storeMedia?.xboxTitleId]);

  const initializedTitleRef = React.useRef<any>(initialTitleItem);
  React.useEffect(() => {
    if (initializedTitleRef.current === initialTitleItem) {
      return;
    }
    initializedTitleRef.current = initialTitleItem;
    if (initialTitleItem) {
      setTitleItem(initialTitleItem);
      setShortcutLoadFailed(false);
    } else if (route.params?.productId) {
      setTitleItem(null);
      setShortcutLoadFailed(true);
    }
    setShowDescModal(false);
    descScrollYRef.current = 0;
    setFocusedBtn('start');
    setFocusedScreenshotIdx(0);
    setOpenScreenshotReq(null);
    setSettings(getSettings());
    setStarTitles(
      Array.isArray(route.params?.starTitles)
        ? route.params.starTitles
        : getStarTitles(),
    );
  }, [initialTitleItem, route.params?.productId, route.params?.starTitles]);

  const baseMedia = React.useMemo(
    () => extractTitleMedia(titleItem),
    [titleItem],
  );

  React.useEffect(() => {
    let cancelled = false;
    setPublisherLogoFailed(false);
    const productId = getTitleProductId(titleItem);
    if (!productId) {
      setStoreMedia(null);
      return;
    }
    const cached = getCachedStoreMedia(productId);
    if (cached) {
      setStoreMedia(cached);
      return;
    }
    setStoreMedia(null);
    fetchStoreMedia(productId).then(fetched => {
      if (!cancelled && fetched) {
        setStoreMedia(fetched);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [titleItem]);

  const posterUrl = baseMedia.posterUrl;
  const heroUrl = baseMedia.heroUrl || storeMedia?.heroUrl || posterUrl;
  const backdropUrl = React.useMemo(
    () => withStoreImageWidth(heroUrl, 360, 65) || heroUrl,
    [heroUrl],
  );
  const screenshots =
    baseMedia.screenshots.length > 0
      ? baseMedia.screenshots
      : storeMedia?.screenshots || [];
  const developerOrPublisher =
    storeMedia?.developerName ||
    baseMedia.developerName ||
    titleItem?.PublisherName ||
    '';
  const publisherLogoUrl =
    storeMedia?.publisherLogoUrl || baseMedia.publisherLogoUrl;
  const mergedCapabilities = React.useMemo(() => {
    const merged = [...baseMedia.capabilities];
    if (storeMedia?.capabilities) {
      for (const cap of storeMedia.capabilities) {
        if (!merged.includes(cap)) {
          merged.push(cap);
        }
      }
    }
    return merged;
  }, [baseMedia.capabilities, storeMedia?.capabilities]);
  const releaseDate = storeMedia?.releaseDate || baseMedia.releaseDate;
  const ageRating = storeMedia?.ageRating || baseMedia.ageRating;

  const isGameOwned = Boolean(
    titleItem?.details?.hasEntitlement || titleItem?.details?.isFreeInStore,
  );
  const isNotOwned = Boolean(titleItem && titleItem.details && !isGameOwned);

  const handleStoreBack = React.useCallback(() => {
    const now = Date.now();
    if (now - lastStoreBackRef.current < 1200 || !storeCanGoBack) {
      setShowStoreModal(false);
    } else {
      lastStoreBackRef.current = now;
      if (storeWebViewRef.current) {
        storeWebViewRef.current.goBack();
      } else {
        setShowStoreModal(false);
      }
    }
  }, [storeCanGoBack]);

  React.useEffect(() => {
    if (!showDescModal) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setShowDescModal(false);
      return true;
    });
    return () => sub.remove();
  }, [showDescModal]);

  React.useEffect(() => {
    if (!showStoreModal) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showPurchaseNotice) {
        setShowPurchaseNotice(false);
        return true;
      }
      handleStoreBack();
      return true;
    });
    return () => sub.remove();
  }, [showStoreModal, showPurchaseNotice, handleStoreBack]);

  const accountTier = React.useMemo(() => {
    if (route.params?.accountTier) {
      return normalizeCloudTier(route.params.accountTier);
    }
    const userKey =
      authentication?._tokenStore?.getUserToken?.()?.data?.gamertag ||
      authentication?._tokenStore?.getUserToken?.()?.data?.gamerpic ||
      storage.getString('user.account_tier_owner') ||
      '';
    return normalizeCloudTier(
      (userKey ? getCachedAccountTier(userKey) : '') ||
        storage.getString('user.account_tier') ||
        'Free',
    );
  }, [route.params?.accountTier, authentication]);

  const isFreeTier = !accountTier || accountTier === 'Free';

  const isPaidQuotaExhausted = React.useMemo(() => {
    if (isFreeTier) {
      return false;
    }
    const snapshot = getServerCloudPlaytimeSnapshot();
    return snapshot?.status === 'exhausted';
  }, [isFreeTier]);

  const isFreeWithAds = React.useMemo(() => {
    return isFreeTier && isFreeWithAdsTitle(titleItem);
  }, [isFreeTier, titleItem]);

  const handleNavigateStream = React.useCallback(async () => {
    if (!titleItem) {
      return;
    }
    const titleId = titleItem.titleId || titleItem.XCloudTitleId;
    const hasValidUsbDevice = await UsbRumbleManager.getHasValidUsbDevice();
    const usbController = await UsbRumbleManager.getUsbController();
    const isUsbMode = settings.bind_usb_device && hasValidUsbDevice;

    const webviewVersion = FullScreenManager.getWebViewVersion();
    const deviceInfos = FullScreenManager.getDeviceInfos();
    let isLagecy = false;
    if (webviewVersion) {
      const verArr = webviewVersion.split('.');
      const mainVer = verArr[0];
      if (deviceInfos.androidVer < 12 && mainVer < 91) {
        isLagecy = true;
      }
    }

    let routeName = 'Stream';
    if (settings.render_engine === 'native') {
      routeName =
        !Platform.isTV && settings.native_portrait_mode
          ? 'NativePortraitStream'
          : 'NativeStream';
    } else if (settings.render_engine === 'nano') {
      routeName = 'NanoStream';
    }

    if (isLagecy && routeName === 'Stream') {
      routeName =
        !Platform.isTV && settings.native_portrait_mode
          ? 'NativePortraitStream'
          : 'NativeStream';
    }

    if (
      routeName !== 'NanoStream' &&
      (warnTitles.indexOf(titleId) > -1 || webviewTitles.indexOf(titleId) > -1)
    ) {
      routeName = 'Stream';
    }

    const postUrl = normalizeImageUrl(titleItem.Image_Poster?.URL) || '';

    const gameTitle =
      titleItem?.ProductTitle ||
      titleItem?.titleName ||
      titleItem?.Title ||
      'Xbox Cloud Gaming';

    navigation.navigate({
      name: routeName,
      params: {
        sessionId: titleId,
        settings,
        streamType: 'cloud',
        postUrl,
        isUsbMode,
        usbController,
        gameTitle,
        titleItem,
        accountTier: accountTier || 'Free',
      },
    });
  }, [titleItem, settings, navigation, accountTier]);

  const handleStartGame = React.useCallback(async () => {
    if (!titleItem || startingGame) {
      return;
    }
    setStartingGame(true);
    try {
      const titleId = titleItem.titleId || titleItem.XCloudTitleId;
      log.info('HandleStartCloudGame titleId:', titleId);
      const hasValidUsbDevice = await UsbRumbleManager.getHasValidUsbDevice();
      const isUsbMode = settings.bind_usb_device && hasValidUsbDevice;

      if (isUsbMode) {
        setShowUsbWarnShowModal(true);
      } else {
        await handleNavigateStream();
      }
    } finally {
      setStartingGame(false);
    }
  }, [titleItem, startingGame, settings.bind_usb_device, handleNavigateStream]);

  const handleBuyGame = React.useCallback(() => {
    const productId =
      getTitleProductId(titleItem) ||
      titleItem?.details?.productId ||
      titleItem?.details?.ProductId ||
      titleItem?.ProductId ||
      titleItem?.productId;
    let url = '';
    if (productId) {
      url = `https://www.xbox.com/games/store/p/${productId}`;
    } else if (titleItem?.ProductTitle) {
      url = `https://www.xbox.com/games/search?q=${encodeURIComponent(
        titleItem.ProductTitle,
      )}`;
    }
    if (url) {
      setStoreUrl(url);
      setShowPurchaseNotice(true);
      setShowStoreModal(true);
    }
  }, [titleItem]);

  const actionRowItems = React.useMemo(() => {
    const items: Array<'start' | 'star' | 'shortcut' | 'buy'> = [
      'start',
      'star',
    ];
    if (isNotOwned) {
      items.push('buy');
    } else if (canAddTitleShortcut) {
      items.push('shortcut');
    }
    return items;
  }, [isNotOwned, canAddTitleShortcut]);

  useGamepadNavigation({
    enabled: isScreenFocused && showDescModal,
    priority: 25,
    onUp: () => {
      const nextY = Math.max(0, descScrollYRef.current - 120);
      descScrollYRef.current = nextY;
      descScrollRef.current?.scrollTo({y: nextY, animated: !reduceMotion});
    },
    onDown: () => {
      const nextY = descScrollYRef.current + 120;
      descScrollYRef.current = nextY;
      descScrollRef.current?.scrollTo({y: nextY, animated: !reduceMotion});
    },
    onSelect: () => {
      setShowDescModal(false);
    },
    onBack: () => {
      setShowDescModal(false);
    },
  });

  useGamepadNavigation({
    enabled: isScreenFocused && showUsbWarnModal,
    priority: 20,
    onSelect: () => {
      setShowUsbWarnShowModal(false);
      handleNavigateStream();
    },
    onBack: () => {
      setShowUsbWarnShowModal(false);
    },
  });

  useGamepadNavigation({
    enabled:
      isScreenFocused && !showUsbWarnModal && !showDescModal && !!titleItem,
    priority: 10,
    onLeft: () => {
      if (showStoreModal) {
        storeWebViewRef.current?.injectJavaScript(
          'window.__gamepadNav && window.__gamepadNav("left"); true;',
        );
        return;
      }
      if (focusedBtn === 'description') {
        return;
      }
      if (focusedBtn === 'screenshots') {
        setFocusedScreenshotIdx(prev => Math.max(0, prev - 1));
        return;
      }
      setFocusedBtn(prev => {
        const idx = actionRowItems.indexOf(prev as any);
        if (idx > 0) {
          return actionRowItems[idx - 1];
        }
        return prev === 'back' ? 'back' : actionRowItems[0];
      });
    },
    onRight: () => {
      if (showStoreModal) {
        storeWebViewRef.current?.injectJavaScript(
          'window.__gamepadNav && window.__gamepadNav("right"); true;',
        );
        return;
      }
      if (focusedBtn === 'description') {
        return;
      }
      if (focusedBtn === 'screenshots') {
        setFocusedScreenshotIdx(prev =>
          Math.min(Math.max(0, screenshots.length - 1), prev + 1),
        );
        return;
      }
      setFocusedBtn(prev => {
        const idx = actionRowItems.indexOf(prev as any);
        if (idx >= 0 && idx < actionRowItems.length - 1) {
          return actionRowItems[idx + 1];
        }
        return prev === 'back' ? 'start' : prev;
      });
    },
    onUp: () => {
      if (showStoreModal) {
        storeWebViewRef.current?.injectJavaScript(
          'window.__gamepadNav && window.__gamepadNav("up"); true;',
        );
        return;
      }
      if (focusedBtn === 'screenshots') {
        setFocusedBtn('start');
        scrollViewRef.current?.scrollTo({y: 0, animated: !reduceMotion});
        return;
      }
      if (focusedBtn === 'description') {
        setFocusedBtn('back');
        scrollViewRef.current?.scrollTo({y: 0, animated: !reduceMotion});
        return;
      }
      if (focusedBtn !== 'back') {
        setFocusedBtn(description ? 'description' : 'back');
        scrollViewRef.current?.scrollTo({y: 0, animated: !reduceMotion});
      }
    },
    onDown: () => {
      if (showStoreModal) {
        storeWebViewRef.current?.injectJavaScript(
          'window.__gamepadNav && window.__gamepadNav("down"); true;',
        );
        return;
      }
      if (focusedBtn === 'back') {
        setFocusedBtn(description ? 'description' : 'start');
        return;
      }
      if (focusedBtn === 'description') {
        setFocusedBtn('start');
        return;
      }
      if (focusedBtn === 'screenshots') {
        scrollViewRef.current?.scrollToEnd({animated: !reduceMotion});
        return;
      }
      if (screenshots.length > 0) {
        setFocusedScreenshotIdx(prev =>
          Math.min(prev, Math.max(0, screenshots.length - 1)),
        );
        setFocusedBtn('screenshots');
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, screenshotsOffsetRef.current - 72),
          animated: !reduceMotion,
        });
      } else {
        scrollViewRef.current?.scrollToEnd({animated: !reduceMotion});
      }
    },
    onSelect: () => {
      if (showStoreModal) {
        if (showPurchaseNotice) {
          setShowPurchaseNotice(false);
          return;
        }
        storeWebViewRef.current?.injectJavaScript(
          'window.__gamepadNav && window.__gamepadNav("select"); true;',
        );
        return;
      }
      if (focusedBtn === 'description' && description) {
        descScrollYRef.current = 0;
        setShowDescModal(true);
      } else if (focusedBtn === 'start') {
        handleStartGame();
      } else if (focusedBtn === 'star') {
        handleToggleStar();
      } else if (focusedBtn === 'shortcut' && canAddTitleShortcut) {
        handleAddToDesktop();
      } else if (focusedBtn === 'buy' && isNotOwned) {
        handleBuyGame();
      } else if (focusedBtn === 'screenshots' && screenshots.length > 0) {
        setOpenScreenshotReq(prev => ({
          index: focusedScreenshotIdx,
          token: (prev?.token ?? 0) + 1,
        }));
      } else {
        navigation.goBack();
      }
    },
    onActionX: () => {
      if (showStoreModal) {
        if (showPurchaseNotice) {
          setShowPurchaseNotice(false);
          return;
        }
        storeWebViewRef.current?.injectJavaScript(
          'window.scrollBy({ top: 350, behavior: "smooth" }); true;',
        );
        return;
      }
      handleStartGame();
    },
    onActionY: () => {
      if (showStoreModal) {
        if (showPurchaseNotice) {
          setShowPurchaseNotice(false);
        }
        setShowStoreModal(false);
        return;
      }
      handleToggleStar();
    },
    onBack: () => {
      if (showStoreModal) {
        if (showPurchaseNotice) {
          setShowPurchaseNotice(false);
          return;
        }
        handleStoreBack();
        return;
      }
      navigation.goBack();
    },
  });

  const handleToggleStar = React.useCallback(() => {
    if (!titleItem) {
      return;
    }
    const targetId = titleItem.XCloudTitleId || titleItem.titleId;
    if (!targetId) {
      return;
    }

    const newStarTitles = starTitles.includes(targetId)
      ? starTitles.filter((id: string) => id !== targetId)
      : [...starTitles, targetId];
    setStarTitles(newStarTitles);

    dispatch({
      type: 'SET_STARS',
      payload: newStarTitles,
    });

    saveStarTitles(newStarTitles);

    if (!reduceMotion) {
      starScaleAnim.setValue(0.85);
      Animated.spring(starScaleAnim, {
        toValue: 1,
        friction: 4,
        tension: 180,
        useNativeDriver: true,
      }).start();
    }
  }, [titleItem, starTitles, dispatch, reduceMotion, starScaleAnim]);

  const handleAddToDesktop = React.useCallback(async () => {
    if (!titleItem || !ShortcutManager?.addTitleShortcut) {
      Alert.alert(t('Warning'), t('TitleShortcutUnavailable'));
      return;
    }

    const productId = getTitleProductId(titleItem);
    if (!productId) {
      Alert.alert(t('Warning'), t('TitleShortcutMissingProduct'));
      return;
    }

    const titleName = titleItem.ProductTitle || productId;
    const iconUrl =
      normalizeImageUrl(titleItem.Image_Tile?.URL) ||
      normalizeImageUrl(titleItem.Image_Poster?.URL) ||
      '';

    saveTitleShortcutSnapshot(titleItem);

    try {
      await ShortcutManager.addTitleShortcut({
        productId,
        titleId: getTitleStreamingId(titleItem),
        xCloudTitleId: titleItem.XCloudTitleId || '',
        titleName,
        iconUrl,
      });
      ToastAndroid.show(t('TitleShortcutRequested'), ToastAndroid.SHORT);
    } catch (e: any) {
      const message =
        e?.code === 'SHORTCUT_UNSUPPORTED' ||
        e?.code === 'UNSUPPORTED_ANDROID_VERSION'
          ? t('TitleShortcutUnavailable')
          : `${t('TitleShortcutFailed')}: ${e?.message || e}`;
      Alert.alert(t('Warning'), message);
    }
  }, [titleItem, t]);

  const isByorg = Boolean(
    titleItem && titleItem.details && !titleItem.details.hasEntitlement,
  );
  const isStar = Boolean(
    titleItem &&
      (starTitles.includes(titleItem.XCloudTitleId) ||
        starTitles.includes(titleItem.titleId)),
  );

  let description =
    titleItem?.ProductDescription || titleItem?.details?.description || '';
  if (!description && titleItem?.XboxTitleId) {
    const fallbackGames = getGames();
    if (
      fallbackGames &&
      fallbackGames[titleItem.XboxTitleId] &&
      fallbackGames[titleItem.XboxTitleId].short_description
    ) {
      description = fallbackGames[titleItem.XboxTitleId].short_description;
    }
  }

  const genres: string[] = Array.isArray(titleItem?.LocalizedCategories)
    ? titleItem.LocalizedCategories.slice(0, 4)
    : [];

  const startButtonLabel = isFreeWithAds
    ? t('Play with ads', {defaultValue: 'Play with ads'})
    : t('Play', {defaultValue: 'Play'});
  const buyButtonLabel = t('Get game');

  const horizontalPadding = isLandscape
    ? isTabletOrDesktop
      ? 36
      : 20
    : isNarrowPortrait
    ? 14
    : 18;

  const landscapeCoverWidth = React.useMemo(() => {
    if (screenHeight < 430) {
      return Math.min(148, Math.max(114, Math.round(screenHeight * 0.36)));
    }
    if (isCompactHeight) {
      return Math.min(176, Math.max(132, Math.round(screenHeight * 0.39)));
    }
    if (isTabletOrDesktop) {
      return Math.min(280, Math.round(screenWidth * 0.22));
    }
    return Math.min(220, Math.round(screenWidth * 0.24));
  }, [isCompactHeight, isTabletOrDesktop, screenHeight, screenWidth]);

  const landscapeCoverHeight = Math.round(landscapeCoverWidth * 1.38);

  const portraitCoverWidth = React.useMemo(() => {
    if (isNarrowPortrait) {
      return Math.min(180, Math.round(screenWidth * 0.52));
    }
    return Math.min(168, Math.max(122, Math.round(screenWidth * 0.36)));
  }, [isNarrowPortrait, screenWidth]);

  const portraitCoverHeight = Math.round(portraitCoverWidth * 1.38);

  const statusBarHeight =
    Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0;

  const renderDescriptionModal = () => {
    if (!showDescModal || !description) {
      return null;
    }
    const modalWidth = isLandscape
      ? Math.min(560, screenWidth - 48)
      : Math.min(360, screenWidth - 32);
    const maxModalHeight = Math.max(220, screenHeight - 48);
    return (
      <Portal>
        <Modal
          visible={showDescModal}
          onDismiss={() => setShowDescModal(false)}
          contentContainerStyle={[
            styles.descModalContainer,
            {
              width: modalWidth,
              maxHeight: maxModalHeight,
              backgroundColor: ui.bgSecondary,
              borderColor: ui.border,
            },
          ]}>
          <View
            style={[styles.descModalHeader, {borderBottomColor: ui.border}]}>
            <Text
              numberOfLines={1}
              style={[styles.descModalTitle, {color: ui.textPrimary}]}>
              {titleItem?.ProductTitle || t('Game details', {defaultValue: 'About this game'})}
            </Text>
            {!gamepadFocusVisible && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Close')}
                onPress={() => setShowDescModal(false)}
                hitSlop={8}
                style={({pressed}) => [
                  styles.descModalCloseBtn,
                  pressed && styles.btnPressed,
                ]}>
                <Icon source="close" size={20} color={ui.textSecondary} />
              </Pressable>
            )}
          </View>
          <ScrollView
            ref={descScrollRef}
            showsVerticalScrollIndicator={true}
            onScroll={e => {
              descScrollYRef.current = e.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
            contentContainerStyle={styles.descModalBody}>
            <Text style={[styles.descModalText, {color: ui.textPrimary}]}>
              {description}
            </Text>
          </ScrollView>
          {gamepadFocusVisible && (
            <View
              style={[styles.descModalFooter, {borderTopColor: ui.border}]}>
              <Text style={[styles.descModalHint, {color: ui.textSecondary}]}>
                {`D-pad ${t('Scroll', {defaultValue: 'Scroll'})}  ·  B ${t('Close')}`}
              </Text>
            </View>
          )}
        </Modal>
      </Portal>
    );
  };

  const renderUsbWarningModal = () => {
    if (!showUsbWarnModal) {
      return null;
    }
    return (
      <Portal>
        <Modal
          visible={showUsbWarnModal}
          onDismiss={() => setShowUsbWarnShowModal(false)}
          contentContainerStyle={styles.usbModalContainer}>
          <Card
            style={[
              styles.usbModalCard,
              {backgroundColor: ui.bgSecondary, borderColor: ui.border},
            ]}>
            <Card.Content style={styles.usbModalContent}>
              <Text style={[styles.usbModalText, {color: ui.textPrimary}]}>
                TIPS1:{' '}
                {t(
                  'It has been detected that you are using the wired connection mode with the Overwrite Android driver. If the USB connection is disconnected during the game, please exit the game and reconnect the controller; otherwise, the controller buttons will become unresponsive',
                )}
              </Text>
              <Text style={[styles.usbModalText, {color: ui.textPrimary}]}>
                TIPS2:{' '}
                {t(
                  'If you are using an Xbox One/S/X controller and encounter unresponsive buttons when entering the game, please press the home button on the controller first',
                )}
              </Text>
              <Button
                mode="contained"
                buttonColor={primaryColor}
                textColor={onPrimaryColor}
                onPress={() => {
                  setShowUsbWarnShowModal(false);
                  handleNavigateStream();
                }}>
                {t('Confirm')}
              </Button>
            </Card.Content>
          </Card>
        </Modal>
      </Portal>
    );
  };

  const renderStoreModal = () => {
    if (!showStoreModal || !storeUrl) {
      return null;
    }
    return (
      <View
        style={[
          styles.storeModalOverlay,
          {
            backgroundColor: ui.bg,
            paddingTop: statusBarHeight,
          },
        ]}>
        <StatusBar
          barStyle={isLight ? 'dark-content' : 'light-content'}
          backgroundColor="transparent"
          translucent={true}
        />
        <View
          style={[
            styles.storeModalHeader,
            {borderBottomColor: ui.border},
          ]}>
          <IconButton
            icon="arrow-left"
            iconColor={ui.textPrimary}
            size={24}
            onPress={handleStoreBack}
          />
          <Text
            variant="titleMedium"
            numberOfLines={1}
            style={[styles.storeModalTitle, {color: ui.textPrimary}]}>
            {titleItem?.ProductTitle || t('Get game')}
          </Text>
          <IconButton
            icon="close"
            iconColor={ui.textPrimary}
            size={24}
            onPress={() => setShowStoreModal(false)}
          />
        </View>
        <WebView
          ref={storeWebViewRef}
          source={{uri: storeUrl}}
          userAgent="Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36"
          javaScriptEnabled={true}
          domStorageEnabled={true}
          startInLoadingState={true}
          injectedJavaScript={STORE_GAMEPAD_INJECTED_JS}
          onLoadEnd={() => {
            storeWebViewRef.current?.injectJavaScript(
              STORE_GAMEPAD_INJECTED_JS,
            );
          }}
          onNavigationStateChange={navState => {
            setStoreCanGoBack(navState.canGoBack);
          }}
          renderLoading={() => (
            <View style={styles.storeLoadingWrap}>
              <ActivityIndicator size="large" color={primaryColor} />
            </View>
          )}
          style={styles.storeWebView}
        />
        {showPurchaseNotice && (
          <View style={styles.purchaseNoticeOverlay}>
            <Card
              style={[
                styles.purchaseNoticeCard,
                {backgroundColor: ui.bgSecondary},
              ]}>
              <Card.Title
                title={t('PurchaseNoticeTitle')}
                titleStyle={{fontWeight: 'bold', color: ui.textPrimary}}
                left={(props: any) => (
                  <IconButton
                    {...props}
                    icon="information-outline"
                    iconColor={primaryColor}
                  />
                )}
              />
              <Card.Content>
                <Text
                  variant="bodyMedium"
                  style={[styles.purchaseNoticeText, {color: ui.textSecondary}]}>
                  {t('PurchaseNoticeDesc')}
                </Text>
              </Card.Content>
              <Card.Actions>
                <Button
                  mode="contained"
                  buttonColor={primaryColor}
                  textColor={onPrimaryColor}
                  onPress={() => setShowPurchaseNotice(false)}>
                  {t('Close')}
                </Button>
              </Card.Actions>
            </Card>
          </View>
        )}
      </View>
    );
  };

  const renderFloatingHeader = () => (
    <View
      style={[
        styles.headerBar,
        {
          paddingTop: insets.top + (isCompactHeight ? 6 : 10),
          paddingLeft: Math.max(horizontalPadding, insets.left + 12),
          paddingRight: Math.max(horizontalPadding, insets.right + 12),
          paddingBottom: isCompactHeight ? 6 : 10,
        },
      ]}>
      <View style={styles.headerLeft}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Back')}
          focusable={true}
          onPress={() => navigation.goBack()}
          style={({pressed, focused}: any) => [
            styles.circleHeaderBtn,
            {backgroundColor: ui.headerBtnBg, borderColor: ui.border},
            (focused || (gamepadFocusVisible && focusedBtn === 'back')) && [
              styles.circleBtnFocused,
              {borderColor: primaryColor},
            ],
            pressed && styles.btnPressed,
          ]}>
          <Icon source="chevron-left" size={22} color={ui.textPrimary} />
        </Pressable>
        <Text
          numberOfLines={1}
          style={[styles.headerAppTitle, {color: ui.textPrimary}]}>
          XStreaming
        </Text>
      </View>
    </View>
  );

  const renderStatusNotices = () => {
    const errStyle = isLight
      ? {
          backgroundColor: '#FEE2E2',
          borderColor: 'rgba(185, 28, 28, 0.25)',
        }
      : null;
    const errColor = isLight ? '#991B1B' : '#FCA5A5';
    const warnStyle = isLight
      ? {
          backgroundColor: '#FEF3C7',
          borderColor: 'rgba(180, 83, 9, 0.25)',
        }
      : {
          backgroundColor: 'rgba(245, 158, 11, 0.12)',
          borderColor: 'rgba(245, 158, 11, 0.28)',
        };
    const warnColor = isLight ? '#92400E' : '#FDE68A';

    return (
      <>
        {isByorg && (
          <View
            style={[
              styles.noticePill,
              isLandscape && styles.noticePillLandscape,
              errStyle,
            ]}>
            <Icon source="alert-circle-outline" size={15} color={errColor} />
            <Text style={[styles.noticeErrorText, {color: errColor}]}>
              {t('byorg')}
            </Text>
          </View>
        )}
        {isPaidQuotaExhausted && (
          <View
            style={[
              styles.noticePill,
              isLandscape && styles.noticePillLandscape,
              errStyle,
            ]}>
            <Icon source="clock-alert-outline" size={15} color={errColor} />
            <Text style={[styles.noticeErrorText, {color: errColor}]}>
              {t(
                'Monthly cloud hours exhausted. Free ad-supported 30-min sessions or Cloud Playtime Packs apply until reset.',
              )}
            </Text>
          </View>
        )}
        {warnTitles.indexOf(titleItem?.titleId) > -1 && (
          <View
            style={[
              styles.noticePill,
              isLandscape && styles.noticePillLandscape,
              warnStyle,
            ]}>
            <Icon source="alert-outline" size={15} color={warnColor} />
            <Text style={[styles.noticeWarnText, {color: warnColor}]}>
              {t('compatibleWarn')}
            </Text>
          </View>
        )}
      </>
    );
  };

  const cloudAccessLabel = isFreeWithAds
    ? t('Stream for free with ads', {defaultValue: 'Free with Ads'})
    : isNotOwned
    ? t('Buy to Play', {defaultValue: 'Buy to Play'})
    : t('Game Pass', {defaultValue: 'Game Pass'});

  const renderGameDetailsCard = () => {
    const metaItems = [
      developerOrPublisher
        ? {
            label: t('Publisher', {defaultValue: 'Publisher'}),
            value: storeMedia?.publisherName || developerOrPublisher,
          }
        : null,
      releaseDate
        ? {
            label: t('Release date', {defaultValue: 'Release Date'}),
            value: releaseDate,
          }
        : null,
      baseMedia.inputSupport
        ? {
            label: t('Input', {defaultValue: 'Input'}),
            value: t(baseMedia.inputSupport, {
              defaultValue: baseMedia.inputSupport,
            }),
          }
        : null,
      ageRating
        ? {
            label: t('Rating', {defaultValue: 'Age Rating'}),
            value: ageRating,
          }
        : null,
      playtimeMinutes !== null
        ? {
            label: t('Playtime', {defaultValue: 'Playtime'}),
            value: formatPlaytime(playtimeMinutes),
          }
        : null,
    ].filter(Boolean) as Array<{label: string; value: string}>;

    return (
      <View
        style={[
          styles.detailsCard,
          {backgroundColor: ui.bgSecondary, borderColor: ui.border},
          isCompactHeight && styles.detailsCardCompact,
        ]}>
        <Text style={[styles.detailsHeading, {color: ui.textPrimary}]}>
          {t('Game details', {defaultValue: 'About this game'})}
        </Text>
        <View style={styles.metaGrid}>
          {metaItems.map(item => (
            <View
              key={item.label}
              style={[
                styles.metaCell,
                {backgroundColor: ui.cardBg},
                isLandscape && styles.metaCellLandscape,
              ]}>
              <Text style={[styles.metaLabel, {color: ui.textSecondary}]}>
                {item.label}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.metaValue, {color: ui.textPrimary}]}>
                {item.value}
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  };

  const renderGameInfoBlock = (compact = false) => (
    <View style={styles.infoBlock}>
      <Text
        style={[
          styles.gameTitle,
          {color: ui.textPrimary},
          isLandscape && !isCompactHeight && styles.gameTitleLarge,
          compact && styles.gameTitleCompact,
        ]}>
        {titleItem?.ProductTitle || ''}
      </Text>

      {!!developerOrPublisher && (
        <View style={styles.publisherRow}>
          {publisherLogoUrl && !publisherLogoFailed ? (
            <Image
              source={{uri: publisherLogoUrl, cache: 'force-cache'}}
              onError={() => setPublisherLogoFailed(true)}
              style={[styles.publisherLogo, {backgroundColor: ui.cardBg}]}
            />
          ) : (
            <Icon
              source="gamepad-circle-outline"
              size={16}
              color={ui.textSecondary}
            />
          )}
          <Text style={[styles.publisherText, {color: ui.textSecondary}]}>
            {developerOrPublisher}
          </Text>
        </View>
      )}

      {(!!cloudAccessLabel || genres.length > 0) && (
        <View style={[styles.genreRow, compact && styles.genreRowCompact]}>
          {!!cloudAccessLabel && (
            <View
              style={[
                styles.accessPill,
                {
                  backgroundColor: hexToRgba(primaryColor, 0.12),
                  borderColor: hexToRgba(primaryColor, 0.28),
                },
              ]}>
              <Icon
                source="cloud-check-outline"
                size={12}
                color={primaryColor}
              />
              <Text style={[styles.accessPillText, {color: primaryColor}]}>
                {cloudAccessLabel}
              </Text>
            </View>
          )}
          {genres.map(genre => (
            <View
              key={genre}
              style={[
                styles.genrePill,
                {backgroundColor: ui.cardBg, borderColor: ui.border},
              ]}>
              <Text style={[styles.genreText, {color: ui.textSecondary}]}>
                {genre}
              </Text>
            </View>
          ))}
        </View>
      )}

      {isLandscape ? renderStatusNotices() : null}

      {!!description && (
        <Pressable
          focusable={true}
          onPress={() => {
            descScrollYRef.current = 0;
            setShowDescModal(true);
          }}
          accessibilityRole="button"
          style={({pressed, focused}: any) => [
            styles.descriptionWrap,
            (focused || (gamepadFocusVisible && focusedBtn === 'description')) && [
              styles.descriptionWrapFocused,
              {
                borderColor: primaryColor,
                backgroundColor: hexToRgba(primaryColor, isLight ? 0.08 : 0.14),
              },
            ],
            pressed && styles.btnPressed,
          ]}>
          <Text
            numberOfLines={
              isCompactHeight ? 2 : isLandscape ? 3 : 4
            }
            style={[
              styles.descriptionText,
              {color: ui.textSecondary},
              compact && styles.descriptionCompact,
            ]}>
            {description}
          </Text>
        </Pressable>
      )}
    </View>
  );

  const renderLandscapeContent = () => (
    <ScrollView
      ref={scrollViewRef}
      style={styles.scrollView}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        paddingTop: isCompactHeight ? 4 : 12,
        paddingBottom: Math.max(20, insets.bottom + 16),
        paddingLeft: Math.max(horizontalPadding, insets.left + 16),
        paddingRight: Math.max(horizontalPadding, insets.right + 16),
      }}>
      <View
        style={[
          styles.landscapeHeroRow,
          isCompactHeight && styles.landscapeHeroRowCompact,
        ]}>
        {posterUrl && (
          <View
            style={[
              styles.coverFrame,
              {
                width: landscapeCoverWidth,
                height: landscapeCoverHeight,
              },
            ]}>
            <Image
              source={{uri: posterUrl, cache: 'force-cache'}}
              resizeMode="cover"
              style={styles.coverImage}
            />
          </View>
        )}

        <View
          style={[
            styles.landscapeRightCol,
            isCompactHeight && styles.landscapeRightColCompact,
          ]}>
          {renderGameInfoBlock(isCompactHeight)}

          <View
            style={[
              styles.landscapeActionsRow,
              isCompactHeight && styles.landscapeActionsRowCompact,
            ]}>
            <PrimaryPlayButton
              label={startButtonLabel}
              onPress={handleStartGame}
              loading={startingGame}
              disabled={!titleItem}
              focused={gamepadFocusVisible && focusedBtn === 'start'}
              hasTVPreferredFocus={true}
              compact={isCompactHeight}
            />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isStar
                  ? t('Favorited', {defaultValue: 'Favorit'})
                  : t('Add to favorites', {defaultValue: 'Tambah ke Favorit'})
              }
              focusable={true}
              onPress={handleToggleStar}
              style={({pressed, focused}: any) => [
                styles.secondaryActionBtn,
                {backgroundColor: ui.cardBg, borderColor: ui.border},
                isCompactHeight && styles.secondaryActionBtnCompact,
                (focused || (gamepadFocusVisible && focusedBtn === 'star')) && [
                  styles.secondaryBtnFocused,
                  {borderColor: primaryColor},
                ],
                pressed && styles.btnPressed,
              ]}>
              <Icon
                source={isStar ? 'bookmark-multiple' : 'bookmark-multiple-outline'}
                size={18}
                color={isStar ? primaryColor : ui.textPrimary}
              />
              <Text
                style={[styles.secondaryActionText, {color: ui.textPrimary}]}>
                {isStar
                  ? t('Favorited', {defaultValue: 'Favorit'})
                  : t('Add to favorites', {defaultValue: 'Tambah ke Favorit'})}
              </Text>
            </Pressable>

            {(canAddTitleShortcut || isNotOwned) && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  isNotOwned ? buyButtonLabel : t('Add to desktop')
                }
                focusable={true}
                onPress={isNotOwned ? handleBuyGame : handleAddToDesktop}
                style={({pressed, focused}: any) => [
                  isNotOwned
                    ? styles.secondaryActionBtn
                    : styles.circleActionBtn,
                  {backgroundColor: ui.cardBg, borderColor: ui.border},
                  isNotOwned &&
                    isCompactHeight &&
                    styles.secondaryActionBtnCompact,
                  (focused ||
                    (gamepadFocusVisible &&
                      focusedBtn === (isNotOwned ? 'buy' : 'shortcut'))) && [
                    isNotOwned
                      ? styles.secondaryBtnFocused
                      : styles.circleBtnFocused,
                    {borderColor: primaryColor},
                  ],
                  pressed && styles.btnPressed,
                ]}>
                <Icon
                  source={isNotOwned ? 'shopping-outline' : 'home-plus-outline'}
                  size={isNotOwned ? 17 : 20}
                  color={ui.textPrimary}
                />
                {isNotOwned && (
                  <Text
                    style={[
                      styles.secondaryActionText,
                      {color: ui.textPrimary},
                    ]}>
                    {buyButtonLabel}
                  </Text>
                )}
              </Pressable>
            )}
          </View>

          <CloudInfoStrip
            compact={isCompactHeight}
            capabilities={mergedCapabilities}
          />
        </View>
      </View>

      <View
        onLayout={e => {
          screenshotsOffsetRef.current = e.nativeEvent.layout.y;
        }}>
        {showHeavyMedia && (
          <ScreenshotGallery
            screenshots={screenshots}
            compact={isCompactHeight}
            isLandscape={true}
            focusedIndex={
              gamepadFocusVisible && focusedBtn === 'screenshots'
                ? focusedScreenshotIdx
                : null
            }
            openIndexRequest={openScreenshotReq}
          />
        )}
      </View>

      {renderGameDetailsCard()}
    </ScrollView>
  );

  const renderPortraitContent = () => (
    <>
      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: 6,
          paddingBottom: 20,
          paddingHorizontal: horizontalPadding,
        }}>
        <View
          style={[
            styles.portraitHeroRow,
            isNarrowPortrait && styles.portraitHeroStacked,
          ]}>
          {posterUrl && (
            <View
              style={[
                styles.coverFrame,
                isNarrowPortrait && styles.coverFrameCentered,
                {
                  width: portraitCoverWidth,
                  height: portraitCoverHeight,
                },
              ]}>
              <Image
                source={{uri: posterUrl, cache: 'force-cache'}}
                resizeMode="cover"
                style={styles.coverImage}
              />
            </View>
          )}

          <View
            style={[
              styles.portraitInfoCol,
              isNarrowPortrait && styles.portraitInfoColStacked,
            ]}>
            {renderGameInfoBlock(isNarrowPortrait)}
          </View>
        </View>

        {isByorg ||
        isPaidQuotaExhausted ||
        warnTitles.indexOf(titleItem?.titleId) > -1 ? (
          <View style={styles.portraitNoticesWrap}>{renderStatusNotices()}</View>
        ) : null}

        <View style={styles.portraitPrimaryRow}>
          <PrimaryPlayButton
            label={startButtonLabel}
            onPress={handleStartGame}
            loading={startingGame}
            disabled={!titleItem}
            focused={gamepadFocusVisible && focusedBtn === 'start'}
            fullWidth={true}
          />

          <Animated.View style={{transform: [{scale: starScaleAnim}]}}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Stars')}
              focusable={true}
              onPress={handleToggleStar}
              style={({pressed, focused}: any) => [
                styles.circleActionBtn,
                {backgroundColor: ui.cardBg, borderColor: ui.border},
                (focused || (gamepadFocusVisible && focusedBtn === 'star')) && [
                  styles.circleBtnFocused,
                  {borderColor: primaryColor},
                ],
                pressed && styles.btnPressed,
              ]}>
              <Icon
                source={isStar ? 'bookmark-multiple' : 'bookmark-multiple-outline'}
                size={21}
                color={isStar ? primaryColor : ui.textPrimary}
              />
            </Pressable>
          </Animated.View>

          {(canAddTitleShortcut || isNotOwned) && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isNotOwned ? buyButtonLabel : t('Add to desktop')
              }
              focusable={true}
              onPress={isNotOwned ? handleBuyGame : handleAddToDesktop}
              style={({pressed, focused}: any) => [
                styles.circleActionBtn,
                {backgroundColor: ui.cardBg, borderColor: ui.border},
                (focused ||
                  (gamepadFocusVisible &&
                    focusedBtn === (isNotOwned ? 'buy' : 'shortcut'))) && [
                  styles.circleBtnFocused,
                  {borderColor: primaryColor},
                ],
                pressed && styles.btnPressed,
              ]}>
              <Icon
                source={isNotOwned ? 'shopping-outline' : 'home-plus-outline'}
                size={20}
                color={ui.textPrimary}
              />
            </Pressable>
          )}
        </View>

        <CloudInfoStrip capabilities={mergedCapabilities} />

        <View
          onLayout={e => {
            screenshotsOffsetRef.current = e.nativeEvent.layout.y;
          }}>
          {showHeavyMedia && (
            <ScreenshotGallery
              screenshots={screenshots}
              isLandscape={false}
              focusedIndex={
                gamepadFocusVisible && focusedBtn === 'screenshots'
                  ? focusedScreenshotIdx
                  : null
              }
              openIndexRequest={openScreenshotReq}
            />
          )}
        </View>

        {renderGameDetailsCard()}
      </ScrollView>
    </>
  );

  return (
    <View style={[styles.container, {backgroundColor: ui.bg}]}>
      <StatusBar
        barStyle={isLight ? 'dark-content' : 'light-content'}
        backgroundColor="transparent"
        translucent={true}
      />

      {showHeavyMedia && backdropUrl && (
        <View style={styles.backdropWrap} pointerEvents="none">
          <Image
            source={{uri: backdropUrl, cache: 'force-cache'}}
            resizeMode="cover"
            resizeMethod={Platform.OS === 'android' ? 'resize' : 'auto'}
            fadeDuration={0}
            blurRadius={
              Platform.isTV ? 4 : Platform.OS === 'android' ? 4 : 18
            }
            style={[styles.backdropImage, {opacity: ui.backdropOpacity}]}
          />
          <View
            pointerEvents="none"
            renderToHardwareTextureAndroid={true}
            style={StyleSheet.absoluteFill}>
          <Svg
            key={`${isLandscape ? 'scrim_l' : 'scrim_p'}_${isLight ? 'lt' : 'dk'}`}
            width="100%"
            height="100%"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="heroScrimV" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={ui.scrimColor} stopOpacity="0.42" />
                <Stop offset="0.48" stopColor={ui.scrimColor} stopOpacity="0.78" />
                <Stop offset="0.82" stopColor={ui.scrimColor} stopOpacity="0.96" />
                <Stop offset="1" stopColor={ui.scrimColor} stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect
              x="0"
              y="0"
              width="100"
              height="100"
              fill="url(#heroScrimV)"
            />
          </Svg>
          </View>
        </View>
      )}

      <Spinner
        loading={!titleItem && !shortcutLoadFailed}
        text={t('Loading...')}
      />

      {renderUsbWarningModal()}
      {renderDescriptionModal()}

      {shortcutLoadFailed && (
        <View style={styles.errorWrap}>
          <HelperText type="error" visible={true}>
            {t('TitleShortcutExpired')}
          </HelperText>
          <Button mode="text" onPress={() => navigation.goBack()}>
            {t('Back')}
          </Button>
        </View>
      )}

      {titleItem && (
        <Animated.View style={[styles.mainWrap, {opacity: fadeAnim}]}>
          {renderFloatingHeader()}
          {isLandscape ? renderLandscapeContent() : renderPortraitContent()}
        </Animated.View>
      )}

      {renderStoreModal()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: PALETTE.bg,
  },
  backdropWrap: {
    ...StyleSheet.absoluteFillObject,
  },
  backdropImage: {
    width: '100%',
    height: '100%',
    opacity: 0.62,
  },
  mainWrap: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  errorWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 20,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  headerAppTitle: {
    color: PALETTE.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  circleHeaderBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(29, 35, 44, 0.78)',
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleActionBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: PALETTE.cardBg,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portraitNoticesWrap: {
    marginTop: 12,
  },
  circleBtnFocused: {
    borderColor: '#FFFFFF',
    borderWidth: 2,
  },
  btnPressed: {
    opacity: 0.85,
    transform: [{scale: 0.96}],
  },
  moreMenuCard: {
    position: 'absolute',
    backgroundColor: PALETTE.bgSecondary,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PALETTE.border,
    paddingVertical: 6,
    minWidth: 180,
    zIndex: 30,
  },
  moreMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  moreMenuItemPressed: {
    backgroundColor: PALETTE.cardBg,
  },
  moreMenuText: {
    color: PALETTE.textPrimary,
    fontSize: 13.5,
    fontWeight: '600',
  },
  portraitHeroRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  portraitHeroStacked: {
    flexDirection: 'column',
    alignItems: 'center',
  },
  portraitInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  portraitInfoColStacked: {
    width: '100%',
    marginTop: 12,
  },
  landscapeHeroRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 28,
  },
  landscapeHeroRowCompact: {
    gap: 18,
  },
  landscapeRightCol: {
    flex: 1,
    minWidth: 0,
  },
  landscapeRightColCompact: {
    justifyContent: 'flex-start',
  },
  coverFrame: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: PALETTE.cardBg,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  coverFrameCentered: {
    alignSelf: 'center',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  infoBlock: {
    minWidth: 0,
  },
  gameTitle: {
    color: PALETTE.textPrimary,
    fontSize: 19,
    fontWeight: '700',
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  gameTitleLarge: {
    fontSize: 32,
    lineHeight: 38,
  },
  gameTitleCompact: {
    fontSize: 18,
    lineHeight: 23,
  },
  publisherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 6,
  },
  publisherLogo: {
    width: 18,
    height: 18,
    borderRadius: 4,
    backgroundColor: PALETTE.cardBg,
  },
  publisherText: {
    color: PALETTE.textSecondary,
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  genreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  genreRowCompact: {
    marginTop: 6,
  },
  accessPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  accessPillText: {
    color: PALETTE.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  genrePill: {
    backgroundColor: PALETTE.cardBg,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  genreText: {
    color: PALETTE.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  descriptionWrap: {
    marginTop: 6,
    marginHorizontal: -8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  descriptionWrapFocused: {
    borderWidth: 1.5,
  },
  descModalContainer: {
    alignSelf: 'center',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  descModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  descModalTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
  },
  descModalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  descModalBody: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  descModalText: {
    fontSize: 14,
    lineHeight: 22,
  },
  descModalFooter: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'flex-end',
  },
  descModalHint: {
    fontSize: 12,
    fontWeight: '500',
  },
  descriptionText: {
    color: PALETTE.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  descriptionCompact: {
    fontSize: 12,
    lineHeight: 18,
  },
  noticePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.28)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 8,
    marginBottom: 4,
  },
  noticePillLandscape: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    marginTop: 10,
    marginBottom: 2,
  },
  noticeErrorText: {
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    flexShrink: 1,
  },
  noticeWarnText: {
    color: '#FDE68A',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    flexShrink: 1,
  },
  portraitPrimaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
    marginBottom: 8,
  },
  landscapeActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    marginTop: 14,
  },
  landscapeActionsRowCompact: {
    marginTop: 10,
    gap: 10,
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 24,
    backgroundColor: PALETTE.cardBg,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  secondaryActionBtnCompact: {
    height: 42,
    borderRadius: 21,
    paddingHorizontal: 14,
  },
  secondaryActionText: {
    color: PALETTE.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryBtnFocused: {
    borderColor: '#FFFFFF',
    borderWidth: 2,
  },
  detailsCard: {
    marginTop: 16,
    backgroundColor: PALETTE.bgSecondary,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 16,
    gap: 10,
  },
  detailsCardCompact: {
    marginTop: 12,
    padding: 12,
    gap: 8,
  },
  detailsHeading: {
    color: PALETTE.textPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  detailsDescription: {
    color: PALETTE.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  metaCell: {
    width: '47%',
    minWidth: 130,
    backgroundColor: PALETTE.cardBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  metaCellLandscape: {
    width: 'auto',
    minWidth: 150,
    flexGrow: 1,
  },
  metaLabel: {
    color: PALETTE.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 2,
  },
  metaValue: {
    color: PALETTE.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  queueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: PALETTE.cardBg,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  queueBadgeText: {
    color: PALETTE.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  bottomActionBar: {
    backgroundColor: PALETTE.bgSecondary,
    borderTopWidth: 1,
    borderTopColor: PALETTE.border,
    paddingTop: 10,
  },
  bottomBarTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  bottomBarHint: {
    color: PALETTE.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  bottomBackBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: PALETTE.cardBg,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  bottomBackText: {
    color: PALETTE.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  usbModalContainer: {
    marginHorizontal: '5%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  usbModalCard: {
    backgroundColor: PALETTE.bgSecondary,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  usbModalContent: {
    gap: 12,
  },
  usbModalText: {
    color: PALETTE.textPrimary,
    lineHeight: 20,
  },
  storeModalOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
  },
  storeModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
  },
  storeModalTitle: {
    flex: 1,
    color: PALETTE.textPrimary,
    fontWeight: 'bold',
    marginLeft: 4,
  },
  storeWebView: {
    flex: 1,
  },
  storeLoadingWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  purchaseNoticeOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 10000,
  },
  purchaseNoticeCard: {
    maxWidth: 480,
    width: '100%',
    borderRadius: 12,
    backgroundColor: PALETTE.bgSecondary,
  },
  purchaseNoticeText: {
    color: PALETTE.textSecondary,
    lineHeight: 22,
    marginVertical: 8,
  },
});

export default TitleDetail;
