import React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {Button, Card, Divider, Switch, Text, useTheme} from 'react-native-paper';
import {useTranslation} from 'react-i18next';
import {
  DEFAULT_PERFORMANCE_ITEMS,
  MINIMAL_PERFORMANCE_ITEMS,
  normalizePerformanceItems,
  PERFORMANCE_METRIC_KEYS,
  PERFORMANCE_METRIC_LABEL_KEYS,
  type PerformanceItems,
  type PerformanceMetricKey,
} from '../common/performancePanel';
import {getSettings, saveSettings} from '../store/settingStore';
import {
  useGamepadActiveState,
  useGamepadNavigation,
} from '../utils/useGamepadNavigation';
import GamepadFooterHints from '../components/GamepadFooterHints';

type Props = {
  navigation: any;
};

const PerfItemsSettings: React.FC<Props> = ({navigation}) => {
  const {t} = useTranslation();
  const theme = useTheme();
  const scrollViewRef = React.useRef<ScrollView>(null);

  const [items, setItems] = React.useState<PerformanceItems>(() =>
    normalizePerformanceItems(getSettings().performance_items),
  );
  const [focusedIndex, setFocusedIndex] = React.useState(0);
  const [isGamepadActive, setIsGamepadActive] = useGamepadActiveState();

  React.useEffect(() => {
    navigation.setOptions({
      title: t('PerfItemsTitle', {defaultValue: 'Performance metrics'}),
    });
  }, [navigation, t]);

  const metricCount = PERFORMANCE_METRIC_KEYS.length;
  // Index layout: 0 = Minimal preset, 1 = All preset, 2..12 = 11 metrics, 13 = Save, 14 = Back
  const saveIndex = 2 + metricCount;
  const backIndex = saveIndex + 1;
  const totalCount = backIndex + 1;

  const toggleMetric = React.useCallback((key: PerformanceMetricKey) => {
    setItems(prev => ({...prev, [key]: !prev[key]}));
  }, []);

  const handleSave = React.useCallback(() => {
    const current = getSettings();
    saveSettings({...current, performance_items: items});
    navigation.goBack();
  }, [items, navigation]);

  useGamepadNavigation({
    onUp: () => {
      setFocusedIndex(prev => (prev > 0 ? prev - 1 : totalCount - 1));
    },
    onDown: () => {
      setFocusedIndex(prev => (prev < totalCount - 1 ? prev + 1 : 0));
    },
    onLeft: () => {
      if (focusedIndex === 1) {
        setFocusedIndex(0);
      }
    },
    onRight: () => {
      if (focusedIndex === 0) {
        setFocusedIndex(1);
      }
    },
    onSelect: () => {
      if (focusedIndex === 0) {
        setItems({...MINIMAL_PERFORMANCE_ITEMS});
      } else if (focusedIndex === 1) {
        setItems({...DEFAULT_PERFORMANCE_ITEMS});
      } else if (focusedIndex >= 2 && focusedIndex < saveIndex) {
        const key = PERFORMANCE_METRIC_KEYS[focusedIndex - 2];
        if (key) {
          toggleMetric(key);
        }
      } else if (focusedIndex === saveIndex) {
        handleSave();
      } else if (focusedIndex === backIndex) {
        navigation.goBack();
      }
    },
    onBack: () => {
      navigation.goBack();
    },
  });

  const showPad = isGamepadActive || Platform.isTV;

  React.useEffect(() => {
    if (!showPad) {
      return;
    }
    if (focusedIndex >= 2 && focusedIndex < saveIndex) {
      const y = Math.max(0, (focusedIndex - 3) * 52);
      scrollViewRef.current?.scrollTo({y, animated: true});
    } else if (focusedIndex <= 1) {
      scrollViewRef.current?.scrollTo({y: 0, animated: true});
    }
  }, [focusedIndex, saveIndex, showPad]);

  return (
    <View
      style={styles.container}
      onTouchStart={() => {
        if (!Platform.isTV) {
          setIsGamepadActive(false);
        }
      }}>
      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        contentContainerStyle={showPad ? {paddingBottom: 64} : undefined}>
        <Card style={styles.heroCard}>
          <Card.Content>
            <Text style={styles.heroDesc}>
              {t('PerfItemsDesc', {
                defaultValue:
                  'Choose which metrics appear in the performance overlay',
              })}
            </Text>
          </Card.Content>
        </Card>

        <View style={styles.presetRow}>
          <Button
            mode={showPad && focusedIndex === 0 ? 'contained' : 'outlined'}
            compact
            style={styles.presetBtn}
            onPress={() => setItems({...MINIMAL_PERFORMANCE_ITEMS})}>
            {t('PerfPresetMinimal', {defaultValue: 'Minimal'})}
          </Button>
          <Button
            mode={showPad && focusedIndex === 1 ? 'contained' : 'outlined'}
            compact
            style={styles.presetBtn}
            onPress={() => setItems({...DEFAULT_PERFORMANCE_ITEMS})}>
            {t('PerfPresetAll', {defaultValue: 'All'})}
          </Button>
        </View>

        <Divider />

        {PERFORMANCE_METRIC_KEYS.map((key, idx) => {
          const rowIndex = 2 + idx;
          const isFocused = showPad && focusedIndex === rowIndex;
          const active = items[key];
          return (
            <Pressable
              key={key}
              onPress={() => toggleMetric(key)}
              style={[
                styles.row,
                isFocused && {
                  backgroundColor: theme.dark
                    ? 'rgba(255, 255, 255, 0.08)'
                    : 'rgba(0, 0, 0, 0.06)',
                  borderColor: theme.colors.primary,
                },
              ]}>
              <Text
                style={[
                  styles.rowLabel,
                  isFocused && {color: theme.colors.primary, fontWeight: '700'},
                ]}>
                {t(PERFORMANCE_METRIC_LABEL_KEYS[key])}
              </Text>
              <Switch
                value={active}
                onValueChange={() => toggleMetric(key)}
                color={theme.colors.primary}
              />
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.buttonWrap}>
        <Button
          mode={showPad && focusedIndex === saveIndex ? 'contained' : 'elevated'}
          buttonColor={
            showPad && focusedIndex === saveIndex
              ? theme.colors.primary
              : undefined
          }
          textColor={
            showPad && focusedIndex === saveIndex ? '#FFFFFF' : undefined
          }
          style={styles.button}
          onPress={handleSave}>
          {t('Save')}
        </Button>
        <Button
          mode={showPad && focusedIndex === backIndex ? 'contained' : 'text'}
          buttonColor={
            showPad && focusedIndex === backIndex
              ? theme.colors.primary
              : undefined
          }
          textColor={
            showPad && focusedIndex === backIndex ? '#FFFFFF' : undefined
          }
          style={styles.button}
          onPress={() => navigation.goBack()}>
          {t('Back')}
        </Button>
      </View>

      <GamepadFooterHints
        visible={showPad}
        hints={[
          {button: 'A', label: t('Select')},
          {button: 'B', label: t('Back')},
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: 14,
  },
  heroCard: {
    marginTop: 12,
    marginBottom: 10,
  },
  heroDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  presetBtn: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginVertical: 2,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  rowLabel: {
    fontSize: 15,
    flex: 1,
    marginRight: 12,
  },
  buttonWrap: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  button: {
    borderRadius: 10,
  },
});

export default PerfItemsSettings;
