export interface ResolvedTitleMedia {
  posterUrl: string | null;
  heroUrl: string | null;
  screenshots: string[];
  developerName: string | null;
  publisherName: string | null;
  publisherLogoUrl: string | null;
  capabilities: string[];
  releaseDate: string | null;
  ageRating: string | null;
  inputSupport: string | null;
}

export interface StoreEnrichedMedia {
  screenshots: string[];
  heroUrl: string | null;
  developerName: string | null;
  publisherName: string | null;
  publisherLogoUrl: string | null;
  capabilities: string[];
  releaseDate: string | null;
  ageRating: string | null;
  xboxTitleId?: string | null;
}

const storeMediaCache = new Map<string, StoreEnrichedMedia>();

export const getCachedStoreMedia = (
  productId?: string | null,
): StoreEnrichedMedia | null => {
  if (!productId || typeof productId !== 'string') {
    return null;
  }
  return storeMediaCache.get(productId.trim()) || null;
};

const PUBLISHER_DOMAINS: Array<[string, string]> = [
  ['xbox', 'xbox.com'],
  ['microsoft', 'xbox.com'],
  ['ubisoft', 'ubisoft.com'],
  ['electronic arts', 'ea.com'],
  ['ea ', 'ea.com'],
  ['bethesda', 'bethesda.net'],
  ['activision', 'activision.com'],
  ['blizzard', 'blizzard.com'],
  ['rockstar', 'rockstargames.com'],
  ['capcom', 'capcom.com'],
  ['square enix', 'square-enix-games.com'],
  ['sega', 'sega.com'],
  ['bandai namco', 'bandainamcoent.com'],
  ['embark', 'embark-studios.com'],
  ['2k', '2k.com'],
  ['take-two', 'take2games.com'],
  ['warner', 'warnerbrosgames.com'],
  ['cd projekt', 'cdprojektred.com'],
  ['deep silver', 'deepsilver.com'],
  ['focus entertainment', 'focus-entmt.com'],
  ['devolver', 'devolverdigital.com'],
  ['paradox', 'paradoxinteractive.com'],
  ['505 games', '505games.com'],
  ['team17', 'team17.com'],
  ['bungie', 'bungie.net'],
  ['epic games', 'epicgames.com'],
  ['konami', 'konami.com'],
  ['snk', 'snk-corp.co.jp'],
  ['koei tecmo', 'koeitecmoamerica.com'],
  ['rebellion', 'rebellion.com'],
  ['thq nordic', 'thqnordic.com'],
  ['neowiz', 'neowiz.com'],
  ['krafton', 'krafton.com'],
  ['nexon', 'nexon.com'],
  ['riot', 'riotgames.com'],
  ['atlus', 'atlus.com'],
];

const resolvePublisherDomain = (
  publisherName?: string | null,
  websiteUri?: string | null,
): string | null => {
  if (websiteUri && typeof websiteUri === 'string') {
    try {
      const normalized = websiteUri.startsWith('http')
        ? websiteUri
        : `https://${websiteUri}`;
      const match = normalized.match(/^https?:\/\/([^/:?#]+)/i);
      if (match && match[1]) {
        return match[1].replace(/^www\./i, '');
      }
    } catch {}
  }
  if (publisherName && typeof publisherName === 'string') {
    const lower = publisherName.toLowerCase();
    for (const [needle, domain] of PUBLISHER_DOMAINS) {
      if (lower.includes(needle)) {
        return domain;
      }
    }
  }
  return null;
};

export const buildPublisherLogoUrl = (
  publisherName?: string | null,
  websiteUri?: string | null,
): string | null => {
  const domain = resolvePublisherDomain(publisherName, websiteUri);
  if (!domain) {
    return null;
  }
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(
    domain,
  )}&sz=64`;
};

export const normalizeImageUrl = (raw: any): string | null => {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return trimmed.startsWith('//') ? `https:${trimmed}` : `https://${trimmed}`;
};

export const withStoreImageWidth = (
  url: string | null | undefined,
  width: number,
  quality = 75,
): string | null => {
  if (!url) {
    return null;
  }
  if (
    !url.includes('store-images.s-microsoft.com') &&
    !url.includes('images-eds-ssl.xboxlive.com')
  ) {
    return url;
  }
  if (/[?&]w=\d+/i.test(url)) {
    return url;
  }
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}w=${width}&q=${quality}`;
};

const formatReleaseDate = (raw: any): string | null => {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  const year = parsed.getUTCFullYear();
  if (year < 1990 || year > 2100) {
    return null;
  }
  return parsed.toISOString().slice(0, 10);
};

const extractCapabilitiesFromTitle = (titleItem: any): string[] => {
  const caps: string[] = [];
  const pushCap = (label: string) => {
    if (!caps.includes(label)) {
      caps.push(label);
    }
  };

  pushCap('Cloud Gaming');

  const inputTypes: string[] = Array.isArray(titleItem?.InputTypes)
    ? titleItem.InputTypes
    : Array.isArray(titleItem?.details?.supportedInputs)
    ? titleItem.details.supportedInputs
    : [];
  const hasTouch =
    titleItem?.HasTouch === true ||
    titleItem?.details?.supportsTouch === true ||
    inputTypes.some(t => String(t).toLowerCase().includes('touch'));
  if (hasTouch) {
    pushCap('Touch Controls');
  }

  const attrs: any[] = Array.isArray(titleItem?.Attributes)
    ? titleItem.Attributes
    : Array.isArray(titleItem?.Properties?.Attributes)
    ? titleItem.Properties.Attributes
    : [];

  for (const attr of attrs) {
    const name = String(attr?.Name || attr || '').toLowerCase();
    if (name.includes('consolegen9optimized') || name.includes('xboxseries')) {
      pushCap('Optimized for Xbox');
    } else if (name.includes('xblonlinemultiplayer')) {
      pushCap('Online Multiplayer');
    } else if (name.includes('xblonlinecoop') || name.includes('xblocalcoop')) {
      pushCap('Co-op');
    } else if (name.includes('60fps')) {
      pushCap('60 FPS');
    } else if (name.includes('hdr')) {
      pushCap('HDR10');
    }
  }

  return caps;
};

export const extractTitleMedia = (titleItem: any): ResolvedTitleMedia => {
  if (!titleItem) {
    return {
      posterUrl: null,
      heroUrl: null,
      screenshots: [],
      developerName: null,
      publisherName: null,
      publisherLogoUrl: null,
      capabilities: ['Cloud Gaming'],
      releaseDate: null,
      ageRating: null,
      inputSupport: null,
    };
  }

  const imagesArr: any[] = Array.isArray(titleItem.Images)
    ? titleItem.Images
    : [];

  const findImageByPurpose = (purposes: string[]): string | null => {
    for (const purpose of purposes) {
      const match = imagesArr.find(
        img => img?.ImagePurpose === purpose && img?.URL,
      );
      if (match) {
        return normalizeImageUrl(match.URL);
      }
    }
    return null;
  };

  const posterUrl =
    normalizeImageUrl(titleItem.Image_Poster?.URL) ||
    normalizeImageUrl(titleItem.image_urls?.poster) ||
    normalizeImageUrl(titleItem.details?.posterUrl) ||
    normalizeImageUrl(titleItem.posterUrl) ||
    findImageByPurpose(['Poster', 'BoxArt', 'Tile']) ||
    normalizeImageUrl(titleItem.Image_Tile?.URL) ||
    normalizeImageUrl(titleItem.image_urls?.box_art);

  const heroUrl =
    normalizeImageUrl(titleItem.Image_Hero?.URL) ||
    normalizeImageUrl(titleItem.image_urls?.hero) ||
    normalizeImageUrl(titleItem.details?.heroUrl) ||
    findImageByPurpose([
      'SuperHeroArt',
      'TitledHeroArt',
      'Hero',
      'BrandedKeyArt',
    ]) ||
    posterUrl;

  const rawScreens: any[] = [
    ...(Array.isArray(titleItem.Screenshots) ? titleItem.Screenshots : []),
    ...(Array.isArray(titleItem.screenshots) ? titleItem.screenshots : []),
    ...(Array.isArray(titleItem.details?.screenshots)
      ? titleItem.details.screenshots
      : []),
    ...imagesArr.filter(img => img?.ImagePurpose === 'Screenshot'),
  ];

  const seen = new Set<string>();
  const screenshots: string[] = [];
  for (const entry of rawScreens) {
    const url = normalizeImageUrl(
      typeof entry === 'string'
        ? entry
        : entry?.URL || entry?.url || entry?.Uri,
    );
    if (url && !seen.has(url)) {
      seen.add(url);
      screenshots.push(url);
    }
  }

  const developerName =
    titleItem.DeveloperName ||
    titleItem.details?.developerName ||
    titleItem.PublisherName ||
    null;
  const publisherName =
    titleItem.PublisherName ||
    titleItem.details?.publisherName ||
    developerName;
  const publisherLogoUrl = buildPublisherLogoUrl(
    publisherName || developerName,
  );

  const capabilities = extractCapabilitiesFromTitle(titleItem);
  const inputTypes: string[] = Array.isArray(titleItem?.InputTypes)
    ? titleItem.InputTypes
    : [];
  const hasTouch = capabilities.includes('Touch Controls');
  const inputSupport = hasTouch
    ? 'Controller & Touch'
    : inputTypes.length > 0
    ? inputTypes.join(', ')
    : 'Controller';

  return {
    posterUrl,
    heroUrl,
    screenshots,
    developerName,
    publisherName,
    publisherLogoUrl,
    capabilities,
    releaseDate: formatReleaseDate(
      titleItem.OriginalReleaseDate || titleItem.details?.releaseDate,
    ),
    ageRating: null,
    inputSupport,
  };
};

export const fetchStoreMedia = async (
  productId: string,
): Promise<StoreEnrichedMedia | null> => {
  if (!productId) {
    return null;
  }
  const cached = storeMediaCache.get(productId);
  if (cached) {
    return cached;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${encodeURIComponent(
      productId,
    )}&market=US&languages=en-US`;
    const res = await fetch(url, {signal: controller.signal});
    if (!res.ok) {
      return null;
    }
    const json = await res.json();
    const product = json?.Products?.[0];
    const localized = product?.LocalizedProperties?.[0];
    const market = product?.MarketProperties?.[0];
    const props = product?.Properties;
    const images: any[] = Array.isArray(localized?.Images)
      ? localized.Images
      : [];

    const screenshots: string[] = [];
    const seen = new Set<string>();
    let heroUrl: string | null = null;

    for (const img of images) {
      const normalized = normalizeImageUrl(img?.Uri || img?.URL);
      if (!normalized) {
        continue;
      }
      if (img?.ImagePurpose === 'Screenshot' && !seen.has(normalized)) {
        seen.add(normalized);
        screenshots.push(normalized);
      } else if (
        !heroUrl &&
        (img?.ImagePurpose === 'SuperHeroArt' ||
          img?.ImagePurpose === 'TitledHeroArt' ||
          img?.ImagePurpose === 'BrandedKeyArt')
      ) {
        heroUrl = normalized;
      }
    }

    const developerName = localized?.DeveloperName || null;
    const publisherName = localized?.PublisherName || developerName;
    const publisherWebsite = localized?.PublisherWebsiteUri || null;
    const publisherLogoUrl = buildPublisherLogoUrl(
      publisherName || developerName,
      publisherWebsite,
    );

    const capabilities = extractCapabilitiesFromTitle({
      Attributes: props?.Attributes,
      Properties: props,
    });

    const ratings: any[] = Array.isArray(market?.ContentRatings)
      ? market.ContentRatings
      : [];
    const esrb = ratings.find(r => String(r?.RatingSystem).includes('ESRB'));
    const primaryRating = esrb || ratings[0];
    let ageRating: string | null = null;
    if (primaryRating?.RatingId) {
      const rawId = String(primaryRating.RatingId);
      ageRating = rawId.replace(/^ESRB:/i, 'ESRB ').replace(/^PEGI:/i, 'PEGI ');
    }

    const alternateIds: any[] = Array.isArray(product?.AlternateIds)
      ? product.AlternateIds
      : [];
    const xboxTitleAlt = alternateIds.find(
      a => a?.IdType === 'XboxTitleId' && a?.Value,
    );

    const result: StoreEnrichedMedia = {
      screenshots,
      heroUrl,
      developerName,
      publisherName,
      publisherLogoUrl,
      capabilities,
      releaseDate: formatReleaseDate(market?.OriginalReleaseDate),
      ageRating,
      xboxTitleId: xboxTitleAlt ? String(xboxTitleAlt.Value) : null,
    };
    storeMediaCache.set(productId, result);
    return result;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};
