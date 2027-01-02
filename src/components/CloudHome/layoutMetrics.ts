import {EdgeInsets} from 'react-native-safe-area-context';

export type CloudLayoutMode =
  | 'portrait'
  | 'landscape-compact'
  | 'landscape-regular'
  | 'tv';

export interface CloudLayoutMetrics {
  mode: CloudLayoutMode;
  isLandscape: boolean;
  isCompactHeight: boolean;
  isTvMode: boolean;
  showSidebar: boolean;
  sidebarIconOnly: boolean;
  sidebarWidth: number;
  showBottomNav: boolean;
  bottomNavHeight: number;
  showHero: boolean;
  heroHeight: number;
  contentWidth: number;
  paddingH: number;
  safeTop: number;
  safeBottom: number;
  safeLeft: number;
  safeRight: number;
  gap: number;
  cardVariant: 'poster' | 'landscape';
  horizontalCardWidth: number;
  horizontalCardHeight: number;
  visibleCardsCount: number;
  numColumns: number;
  gridCardWidth: number;
  gridCardHeight: number;
  sectionHeight: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export const CLOUD_PALETTE = {
  bg: '#101218',
  bgSecondary: '#151922',
  surface: '#1C222B',
  surfaceElevated: '#242B35',
  primary: '#39D353',
  secondary: '#20A85A',
  textPrimary: '#F5F5F5',
  textSecondary: '#A0A5AE',
  border: 'rgba(255, 255, 255, 0.10)',
} as const;

export function computeCloudLayout(
  screenWidth: number,
  screenHeight: number,
  isTV: boolean,
  insets?: Partial<EdgeInsets>,
  androidStatusBarHeight = 0,
): CloudLayoutMetrics {
  const safeW = Math.max(320, screenWidth || 360);
  const safeH = Math.max(320, screenHeight || 640);
  const isLandscape = safeW > safeH;
  const isCompactHeight = isLandscape && safeH < 500 && !isTV;
  const isTvMode = isTV;

  const mode: CloudLayoutMode = isTvMode
    ? 'tv'
    : !isLandscape
    ? 'portrait'
    : isCompactHeight
    ? 'landscape-compact'
    : 'landscape-regular';

  const overscanX = isTvMode ? clamp(Math.round(safeW * 0.025), 24, 48) : 0;
  const overscanY = isTvMode ? clamp(Math.round(safeH * 0.025), 16, 36) : 0;

  const safeTop =
    (insets?.top && insets.top > 0
      ? insets.top
      : androidStatusBarHeight > 0
      ? androidStatusBarHeight
      : 0) + overscanY;
  const safeBottom = (insets?.bottom || 0) + overscanY;
  const safeLeft = (insets?.left || 0) + overscanX;
  const safeRight = (insets?.right || 0) + overscanX;

  const showSidebar = mode !== 'portrait';
  const sidebarIconOnly = mode === 'landscape-compact';
  const sidebarWidth = !showSidebar
    ? 0
    : mode === 'tv'
    ? clamp(Math.round(safeW * 0.085), 92, 118)
    : mode === 'landscape-compact'
    ? 56
    : safeW >= 1280
    ? 94
    : 78;

  const showBottomNav = mode === 'portrait';
  const bottomNavHeight = showBottomNav ? 74 : 0;

  const availableWidth = Math.max(
    260,
    safeW - safeLeft - safeRight - sidebarWidth,
  );

  const paddingH =
    mode === 'tv'
      ? clamp(Math.round(availableWidth * 0.024), 24, 44)
      : mode === 'landscape-compact'
      ? 12
      : mode === 'landscape-regular'
      ? clamp(Math.round(availableWidth * 0.02), 18, 32)
      : safeW < 360
      ? 12
      : 14;

  const gap = mode === 'tv' ? 16 : mode === 'landscape-compact' ? 8 : 10;

  const showHero =
    (isLandscape && safeH >= 300) || (mode === 'portrait' && safeH >= 480);
  const heroHeight = showHero
    ? mode === 'portrait'
      ? clamp(Math.round(safeH * 0.44), 310, 410)
      : mode === 'tv'
      ? clamp(Math.round(safeH * 0.52), 310, 480)
      : mode === 'landscape-compact'
      ? clamp(Math.round(safeH * 0.54), 192, 232)
      : clamp(Math.round(safeH * 0.48), 280, 440)
    : 0;

  const cardVariant: 'poster' | 'landscape' = isLandscape
    ? 'landscape'
    : 'poster';

  const innerContentWidth = Math.max(220, availableWidth - paddingH * 2);

  let horizontalCardWidth: number;
  let horizontalCardHeight: number;
  let visibleCardsCount: number;

  if (cardVariant === 'landscape' && mode !== 'landscape-compact') {
    const targetVisible =
      innerContentWidth >= 1800
        ? 6.3
        : innerContentWidth >= 1300
        ? 5.3
        : innerContentWidth >= 1000
        ? 4.4
        : 3.4;
    horizontalCardWidth = clamp(
      Math.floor(
        (innerContentWidth - gap * Math.floor(targetVisible)) / targetVisible,
      ),
      180,
      360,
    );
    horizontalCardHeight = Math.round(horizontalCardWidth * (9 / 16));
    visibleCardsCount = Math.max(
      2,
      Math.floor(innerContentWidth / (horizontalCardWidth + gap)),
    );
  } else if (mode === 'landscape-compact') {
    const targetVisible =
      innerContentWidth >= 820 ? 4.6 : innerContentWidth >= 640 ? 3.8 : 3.2;
    horizontalCardWidth = clamp(
      Math.floor(
        (innerContentWidth - gap * Math.floor(targetVisible)) / targetVisible,
      ),
      148,
      204,
    );
    horizontalCardHeight = Math.round(horizontalCardWidth * (9 / 16));
    visibleCardsCount = Math.max(
      3,
      Math.floor(innerContentWidth / (horizontalCardWidth + gap)),
    );
  } else {
    // Portrait: smooth monotonic scaling across phones (2.6-3.1) and tablets (3.6-4.6)
    const targetVisible =
      innerContentWidth >= 700
        ? 4.6
        : innerContentWidth >= 540
        ? 3.6
        : innerContentWidth >= 420
        ? 3.05
        : 2.65;
    horizontalCardWidth = clamp(
      Math.floor(
        (innerContentWidth - gap * Math.floor(targetVisible)) / targetVisible,
      ),
      98,
      172,
    );
    horizontalCardHeight = Math.round(horizontalCardWidth * 1.38);
    visibleCardsCount = Math.max(
      2,
      Math.floor(innerContentWidth / (horizontalCardWidth + gap)),
    );
  }

  let numColumns: number;
  if (cardVariant === 'landscape') {
    numColumns =
      mode === 'landscape-compact'
        ? clamp(Math.floor(innerContentWidth / 145), 4, 6)
        : clamp(Math.floor(innerContentWidth / 200), 4, 7);
  } else if (isLandscape) {
    numColumns = clamp(Math.floor(innerContentWidth / 128), 4, 8);
  } else {
    numColumns =
      innerContentWidth >= 680 ? 5 : innerContentWidth >= 520 ? 4 : 3;
  }

  const gridCardWidth = Math.floor(
    (innerContentWidth - gap * (numColumns - 1)) / numColumns,
  );
  const gridCardHeight =
    cardVariant === 'landscape'
      ? Math.round(gridCardWidth * (9 / 16))
      : Math.round(gridCardWidth * 1.38);

  const sectionHeight =
    horizontalCardHeight +
    (mode === 'tv' ? 68 : mode === 'landscape-compact' ? 46 : 58);

  return {
    mode,
    isLandscape,
    isCompactHeight,
    isTvMode,
    showSidebar,
    sidebarIconOnly,
    sidebarWidth,
    showBottomNav,
    bottomNavHeight,
    showHero,
    heroHeight,
    contentWidth: availableWidth,
    paddingH,
    safeTop,
    safeBottom,
    safeLeft,
    safeRight,
    gap,
    cardVariant,
    horizontalCardWidth,
    horizontalCardHeight,
    visibleCardsCount,
    numColumns,
    gridCardWidth,
    gridCardHeight,
    sectionHeight,
  };
}
