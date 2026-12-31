import React from 'react';
import {Image, Platform, StyleSheet, View} from 'react-native';
import {Icon, useTheme} from 'react-native-paper';

function ImageSources({uris, icon}: {uris: string[]; icon?: string}) {
  const {colors} = useTheme();
  const [index, setIndex] = React.useState(0);
  const uri = uris[index];

  return (
    <View
      style={[styles.image, {backgroundColor: colors.secondaryContainer}]}
      pointerEvents="none">
      {icon && (
        <Icon source={icon} color={colors.onSecondaryContainer} size={24} />
      )}
      {uri && (
        <Image
          key={uri}
          accessible={false}
          source={{uri, cache: 'force-cache'}}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          resizeMethod={Platform.OS === 'android' ? 'resize' : 'auto'}
          fadeDuration={0}
          onError={() => setIndex(prev => prev + 1)}
        />
      )}
    </View>
  );
}

type AchievementImageProps = {
  uris: string[];
  icon?: string;
  revision?: number;
};

function arePropsEqual(
  prev: AchievementImageProps,
  next: AchievementImageProps,
) {
  if (prev.icon !== next.icon || prev.revision !== next.revision) {
    return false;
  }
  if (prev.uris === next.uris) {
    return true;
  }
  if (prev.uris.length !== next.uris.length) {
    return false;
  }
  for (let i = 0; i < prev.uris.length; i++) {
    if (prev.uris[i] !== next.uris[i]) {
      return false;
    }
  }
  return true;
}

function AchievementImage({uris, icon, revision = 0}: AchievementImageProps) {
  const key = React.useMemo(
    () => `${revision}|${uris.join('|')}`,
    [revision, uris],
  );
  return <ImageSources key={key} uris={uris} icon={icon} />;
}

const styles = StyleSheet.create({
  image: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
});

export default React.memo(AchievementImage, arePropsEqual);
