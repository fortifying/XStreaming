import React from 'react';
import {
  View,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  ScrollView,
  TextInput,
} from 'react-native';
import {useTranslation} from 'react-i18next';
import {
  Portal,
  Modal,
  Card,
  RadioButton,
  Text,
  Divider,
  Button,
  IconButton,
  useTheme,
} from 'react-native-paper';
import Draggable from 'react-native-draggable';
import Slider from '@react-native-community/slider';
import GridBackground from './GridBackground';
import GamepadButton from './CustomGamepad/Button';
import CustomTouchButton, {
  ButtonConfig,
  CustomButtonMode,
  CustomButtonShape,
  CustomPadBehavior,
  CustomStickTarget,
  XBOX_ACTION_OPTIONS,
  getControlKey,
  isCustomTouchButton,
  isCustomTouchPad,
} from './CustomGamepad/CustomTouchButton';
import CustomTouchPad from './CustomGamepad/CustomTouchPad';
import {getSettings as getGamepadLayouts} from '../store/gamepadStore';
import {
  createDefaultMacroLayoutButton,
  ensureMacroLayoutButton,
} from '../utils/virtualMacro';
import {
  createDefaultVirtualDPadButton,
  ensureVirtualDPadLayoutButton,
} from '../utils/virtualDPad';

export type {ButtonConfig};

export interface VirtualGamepadEditorProps {
  visible: boolean;
  profileName: string;
  onSave: (buttons: ButtonConfig[]) => void;
  onCancel: () => void;
}

const buildDefaultButtons = (): ButtonConfig[] => {
  const {width, height} = Dimensions.get('window');
  const nexusLeft = width * 0.5 - 20;
  const viewLeft = width * 0.5 - 100;
  const menuLeft = width * 0.5 + 60;
  const dpadSize = 160;

  return [
    {name: 'LeftTrigger', x: 30, y: 40, scale: 1, show: true},
    {name: 'RightTrigger', x: width - 40, y: 40, scale: 1, show: true},
    {name: 'LeftShoulder', x: 30, y: 100, scale: 1, show: true},
    {name: 'RightShoulder', x: width - 40, y: 100, scale: 1, show: true},
    {name: 'A', x: width - 90, y: height - 60, scale: 1, show: true},
    {name: 'B', x: width - 40, y: height - 110, scale: 1, show: true},
    {name: 'X', x: width - 140, y: height - 110, scale: 1, show: true},
    {name: 'Y', x: width - 90, y: height - 160, scale: 1, show: true},
    {name: 'LeftThumb', x: 225, y: height - 80, scale: 1, show: true},
    {name: 'RightThumb', x: width - 235, y: height - 70, scale: 1, show: true},
    {name: 'View', x: viewLeft, y: height - 30, scale: 1, show: true},
    {name: 'Nexus', x: nexusLeft, y: height - 30, scale: 1, show: true},
    {name: 'Menu', x: menuLeft, y: height - 30, scale: 1, show: true},
    createDefaultVirtualDPadButton(15, height - dpadSize - 15, dpadSize, dpadSize),
    {name: 'LeftStick', x: 175, y: height - 205, show: true},
    {name: 'RightStick', x: width - 265, y: height - 195, show: true},
    createDefaultMacroLayoutButton(width, height),
  ];
};

const VirtualGamepadEditor: React.FC<VirtualGamepadEditorProps> = ({
  visible,
  profileName,
  onSave,
  onCancel,
}) => {
  const {t} = useTranslation();
  const theme = useTheme();
  const [buttons, setButtons] = React.useState<ButtonConfig[]>([]);
  const [defaultButtons, setDefaultButtons] = React.useState<ButtonConfig[]>(
    [],
  );
  const [showGrid, setShowGrid] = React.useState(true);
  const [showTips, setShowTips] = React.useState(true);
  const [currentButton, setCurrentButton] = React.useState('');
  const [currentScale, setCurrentScale] = React.useState(1);
  const [currentShow, setCurrentShow] = React.useState(true);
  const [showButtonModal, setShowButtonModal] = React.useState(false);
  const [showPresetsModal, setShowPresetsModal] = React.useState(false);
  const [reloadKey, setReloadKey] = React.useState(Date.now());

  React.useEffect(() => {
    if (!visible) {
      return;
    }
    const defaults = buildDefaultButtons();
    setDefaultButtons(defaults);
    const layouts = getGamepadLayouts();
    const layout = layouts[profileName];
    if (layout && Array.isArray(layout)) {
      const withDPad = ensureVirtualDPadLayoutButton(
        layout,
        createDefaultVirtualDPadButton(
          15,
          Dimensions.get('window').height - 175,
          160,
          160,
        ),
      );
      const withMacro = ensureMacroLayoutButton(
        withDPad,
        createDefaultMacroLayoutButton(
          Dimensions.get('window').width,
          Dimensions.get('window').height,
        ),
      );
      setButtons(withMacro.map(button => ({...button})));
    } else {
      setButtons(defaults.map(button => ({...button})));
    }
    setShowGrid(true);
    setShowTips(true);
    setReloadKey(Date.now());
  }, [visible, profileName]);

  if (!visible) {
    return null;
  }

  const handleDrag = (controlKey: string, x: number, y: number) => {
    const next = buttons.map(button => {
      if (getControlKey(button) === controlKey) {
        return {...button, x: Math.round(x), y: Math.round(y)};
      }
      return button;
    });
    setButtons(next);
  };

  const updateSelectedControl = (
    updater: (button: ButtonConfig) => ButtonConfig,
  ) => {
    setButtons(prev =>
      prev.map(button =>
        getControlKey(button) === currentButton ? updater(button) : button,
      ),
    );
  };

  const handleChangeSize = (scale: number) => {
    updateSelectedControl(button => ({...button, scale}));
  };

  const handleChangeShow = (value: boolean) => {
    setCurrentShow(value);
    updateSelectedControl(button => ({...button, show: value}));
  };

  const handleAddCustomControl = () => {
    const {width, height} = Dimensions.get('window');
    const newId = `custom_${Date.now()}`;
    const newButton: ButtonConfig = {
      id: newId,
      type: 'custom_button',
      name: 'Custom',
      label: 'BTN',
      actions: ['A'],
      shape: 'circle',
      mode: 'hold',
      x: Math.round(width * 0.5 - 32),
      y: Math.round(height * 0.5 - 28),
      scale: 1,
      show: true,
    };
    setButtons(prev => [...prev, newButton]);
    setCurrentButton(newId);
    setCurrentScale(1);
    setCurrentShow(true);
    setReloadKey(Date.now());
    setShowButtonModal(true);
  };

  const handleAddCustomPad = () => {
    const {width, height} = Dimensions.get('window');
    const newId = `pad_${Date.now()}`;
    const newPad: ButtonConfig = {
      id: newId,
      type: 'custom_pad',
      name: 'CustomPad',
      label: 'AIM',
      stick: 'right',
      sensitivity: 1.2,
      x: Math.round(width * 0.58),
      y: Math.round(height * 0.35),
      width: 150,
      height: 110,
      scale: 1,
      show: true,
    };
    setButtons(prev => [...prev, newPad]);
    setCurrentButton(newId);
    setCurrentScale(1);
    setCurrentShow(true);
    setReloadKey(Date.now());
    setShowButtonModal(true);
  };

  const applyShooterPreset = () => {
    const {width, height} = Dimensions.get('window');
    const base = buildDefaultButtons().map(b => {
      if (['A', 'B', 'X', 'Y', 'RightStick'].includes(b.name)) {
        return {...b, show: false};
      }
      return {...b};
    });
    const shooterControls: ButtonConfig[] = [
      {
        id: 'preset_aim_pad',
        type: 'custom_pad',
        name: 'CustomPad',
        label: 'AIM',
        stick: 'right',
        sensitivity: 1.4,
        x: Math.round(width - 250),
        y: Math.round(height * 0.28),
        width: 170,
        height: 120,
        scale: 1,
        show: true,
      },
      {
        id: 'preset_shoot',
        type: 'custom_button',
        name: 'Custom',
        label: 'FIRE',
        actions: ['RightTrigger'],
        shape: 'circle',
        mode: 'hold',
        x: Math.round(width - 110),
        y: Math.round(height - 130),
        scale: 1.2,
        show: true,
      },
      {
        id: 'preset_ads',
        type: 'custom_button',
        name: 'Custom',
        label: 'ADS',
        actions: ['LeftTrigger'],
        shape: 'circle',
        mode: 'toggle',
        x: Math.round(width - 190),
        y: Math.round(height - 100),
        scale: 1,
        show: true,
      },
      {
        id: 'preset_jump',
        type: 'custom_button',
        name: 'Custom',
        label: 'JUMP',
        actions: ['A'],
        shape: 'pill',
        mode: 'hold',
        x: Math.round(width - 130),
        y: Math.round(height - 56),
        scale: 0.9,
        show: true,
      },
      {
        id: 'preset_reload',
        type: 'custom_button',
        name: 'Custom',
        label: 'RELOAD',
        actions: ['X'],
        shape: 'pill',
        mode: 'hold',
        x: Math.round(width - 235),
        y: Math.round(height - 56),
        scale: 0.9,
        show: true,
      },
    ];
    setButtons([...base, ...shooterControls]);
    setShowPresetsModal(false);
    setReloadKey(Date.now());
  };

  const handleDeleteCustomControl = () => {
    setButtons(prev =>
      prev.filter(button => getControlKey(button) !== currentButton),
    );
    setShowButtonModal(false);
    setCurrentButton('');
    setReloadKey(Date.now());
  };

  const handleToggleAction = (actionValue: string) => {
    updateSelectedControl(button => {
      const existing =
        button.actions && button.actions.length > 0 ? button.actions : ['A'];
      const hasAction = existing.includes(actionValue);
      if (hasAction) {
        if (existing.length <= 1) {
          return button;
        }
        return {
          ...button,
          actions: existing.filter(item => item !== actionValue),
        };
      }
      return {...button, actions: [...existing, actionValue]};
    });
  };

  const handleReset = () => {
    setButtons(defaultButtons.map(button => ({...button})));
    setReloadKey(Date.now());
  };

  const handleSave = () => {
    onSave(buttons);
  };

  const selectedControl = buttons.find(
    button => getControlKey(button) === currentButton,
  );

  const renderButtonOptions = () => {
    const isCustom = selectedControl
      ? isCustomTouchButton(selectedControl)
      : false;
    const isPad = selectedControl ? isCustomTouchPad(selectedControl) : false;
    const selectedActions = selectedControl?.actions || ['A'];
    const selectedShape: CustomButtonShape = selectedControl?.shape || 'circle';
    const selectedMode: CustomButtonMode = selectedControl?.mode || 'hold';
    const selectedStick: CustomStickTarget = selectedControl?.stick || 'right';
    const selectedPadMode: CustomPadBehavior =
      selectedControl?.padMode ??
      (selectedStick === 'left' ? 'joystick' : 'swipe');
    const selectedSensitivity = selectedControl?.sensitivity ?? 1.2;

    return (
      <Portal>
        <Modal
          visible={showButtonModal}
          onDismiss={() => setShowButtonModal(false)}
          contentContainerStyle={styles.modal}>
          <Card style={styles.modalCard}>
            <Card.Content>
              <ScrollView
                style={styles.modalScroll}
                keyboardShouldPersistTaps="handled">
                {(isCustom || isPad) && selectedControl && (
                  <View style={styles.title}>
                    <Text style={styles.sectionLabel}>Label</Text>
                    <TextInput
                      value={selectedControl.label ?? ''}
                      placeholder={isPad ? 'e.g. AIM, MOVE' : 'e.g. JUMP, RELOAD'}
                      placeholderTextColor="#9CA3AF"
                      maxLength={16}
                      onChangeText={val =>
                        updateSelectedControl(button => ({
                          ...button,
                          label: val,
                        }))
                      }
                      style={styles.labelInput}
                    />
                  </View>
                )}

                {isPad && selectedControl && (
                  <>
                    <View style={styles.title}>
                      <Text style={styles.sectionLabel}>Target Stick</Text>
                      <View style={styles.segmentRow}>
                        {(['left', 'right'] as CustomStickTarget[]).map(
                          stick => {
                            const active = selectedStick === stick;
                            return (
                              <TouchableOpacity
                                key={stick}
                                onPress={() =>
                                  updateSelectedControl(button => ({
                                    ...button,
                                    stick,
                                    padMode:
                                      stick === 'left' ? 'joystick' : 'swipe',
                                  }))
                                }
                                style={[
                                  styles.segmentButton,
                                  active && styles.segmentButtonActive,
                                ]}>
                                <Text
                                  style={[
                                    styles.segmentText,
                                    active && styles.segmentTextActive,
                                  ]}>
                                  {stick.toUpperCase()} STICK
                                </Text>
                              </TouchableOpacity>
                            );
                          },
                        )}
                      </View>
                    </View>

                    <View style={styles.title}>
                      <Text style={styles.sectionLabel}>Pad Behavior</Text>
                      <View style={styles.segmentRow}>
                        {(['swipe', 'joystick'] as CustomPadBehavior[]).map(
                          behavior => {
                            const active = selectedPadMode === behavior;
                            return (
                              <TouchableOpacity
                                key={behavior}
                                onPress={() =>
                                  updateSelectedControl(button => ({
                                    ...button,
                                    padMode: behavior,
                                  }))
                                }
                                style={[
                                  styles.segmentButton,
                                  active && styles.segmentButtonActive,
                                ]}>
                                <Text
                                  style={[
                                    styles.segmentText,
                                    active && styles.segmentTextActive,
                                  ]}>
                                  {behavior === 'swipe'
                                    ? 'SWIPE (AIM)'
                                    : 'JOYSTICK (MOVE)'}
                                </Text>
                              </TouchableOpacity>
                            );
                          },
                        )}
                      </View>
                    </View>

                    <View style={styles.title}>
                      <Text style={styles.sectionLabel}>
                        Sensitivity: {selectedSensitivity}x
                      </Text>
                      <Slider
                        value={selectedSensitivity}
                        minimumValue={0.5}
                        maximumValue={3}
                        step={0.1}
                        onValueChange={val => {
                          const _val = Math.round(val * 10) / 10;
                          updateSelectedControl(button => ({
                            ...button,
                            sensitivity: _val,
                          }));
                        }}
                        minimumTrackTintColor={theme.colors.primary}
                        maximumTrackTintColor="grey"
                      />
                    </View>
                  </>
                )}

                {isCustom && selectedControl && (
                  <>
                    <View style={styles.title}>
                      <Text style={styles.sectionLabel}>
                        Mapped Action(s): {selectedActions.join(' + ')}
                      </Text>
                      <View style={styles.chipGrid}>
                        {XBOX_ACTION_OPTIONS.map(option => {
                          const active = selectedActions.includes(option.value);
                          return (
                            <TouchableOpacity
                              key={option.value}
                              onPress={() => handleToggleAction(option.value)}
                              style={[
                                styles.optionChip,
                                active && styles.optionChipActive,
                              ]}>
                              <Text
                                style={[
                                  styles.optionChipText,
                                  active && styles.optionChipTextActive,
                                ]}>
                                {active ? `* ${option.label}` : option.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>

                    <View style={styles.title}>
                      <Text style={styles.sectionLabel}>Shape</Text>
                      <View style={styles.segmentRow}>
                        {(['circle', 'pill', 'rect'] as CustomButtonShape[]).map(
                          shape => {
                            const active = selectedShape === shape;
                            return (
                              <TouchableOpacity
                                key={shape}
                                onPress={() =>
                                  updateSelectedControl(button => ({
                                    ...button,
                                    shape,
                                  }))
                                }
                                style={[
                                  styles.segmentButton,
                                  active && styles.segmentButtonActive,
                                ]}>
                                <Text
                                  style={[
                                    styles.segmentText,
                                    active && styles.segmentTextActive,
                                  ]}>
                                  {shape.toUpperCase()}
                                </Text>
                              </TouchableOpacity>
                            );
                          },
                        )}
                      </View>
                    </View>

                    <View style={styles.title}>
                      <Text style={styles.sectionLabel}>Press Mode</Text>
                      <View style={styles.segmentRow}>
                        {(['hold', 'toggle'] as CustomButtonMode[]).map(mode => {
                          const active = selectedMode === mode;
                          return (
                            <TouchableOpacity
                              key={mode}
                              onPress={() =>
                                updateSelectedControl(button => ({
                                  ...button,
                                  mode,
                                }))
                              }
                              style={[
                                styles.segmentButton,
                                active && styles.segmentButtonActive,
                              ]}>
                              <Text
                                style={[
                                  styles.segmentText,
                                  active && styles.segmentTextActive,
                                ]}>
                                {mode === 'hold' ? 'HOLD' : 'TOGGLE'}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  </>
                )}

                {currentButton !== 'LeftStick' &&
                  currentButton !== 'RightStick' && (
                    <>
                      <View style={styles.title}>
                        <Text>
                          {t('Size')}: {currentScale}
                        </Text>
                        <Divider style={styles.divider} />
                      </View>
                      <Slider
                        value={currentScale}
                        minimumValue={0.5}
                        maximumValue={4}
                        step={0.1}
                        onValueChange={val => {
                          const _val = Math.round(val * 10) / 10;
                          setCurrentScale(_val);
                          handleChangeSize(_val);
                        }}
                        minimumTrackTintColor={theme.colors.primary}
                        maximumTrackTintColor="grey"
                      />
                    </>
                  )}

                <View style={styles.title}>
                  <Text>{t('ShowTitle')}</Text>
                  <Divider style={styles.divider} />
                </View>
                <RadioButton.Group
                  onValueChange={val => handleChangeShow(val === 'true')}
                  value={currentShow ? 'true' : 'false'}>
                  <RadioButton.Item label={t('Show')} value="true" />
                  <RadioButton.Item label={t('Hide')} value="false" />
                </RadioButton.Group>

                {(isCustom || isPad) && (
                  <Button
                    mode="outlined"
                    textColor="#F87171"
                    onPress={handleDeleteCustomControl}
                    style={styles.deleteButton}>
                    Delete Control
                  </Button>
                )}
              </ScrollView>
            </Card.Content>
          </Card>
        </Modal>
      </Portal>
    );
  };

  const renderPresetsModal = () => (
    <Portal>
      <Modal
        visible={showPresetsModal}
        onDismiss={() => setShowPresetsModal(false)}
        contentContainerStyle={styles.modal}>
        <Card style={styles.modalCard}>
          <Card.Content>
            <Text style={styles.sectionLabel}>Starter Presets</Text>
            <View style={styles.presetList}>
              <Button
                mode="outlined"
                onPress={() => {
                  handleReset();
                  setShowPresetsModal(false);
                }}
                style={styles.presetButton}>
                Default Xbox Layout
              </Button>
              <Button
                mode="contained"
                onPress={applyShooterPreset}
                style={styles.presetButton}>
                Shooter (Aim Pad + Fire / ADS / Jump)
              </Button>
            </View>
          </Card.Content>
        </Card>
      </Modal>
    </Portal>
  );

  const renderTipsModal = () => (
    <Portal>
      <Modal
        visible={showTips}
        onDismiss={() => setShowTips(false)}
        contentContainerStyle={styles.modal}>
        <Card>
          <Card.Content>
            <Text>
              TIPS1:{' '}
              {t(
                'The position of custom virtual buttons may have discrepancies with actual rendering. Please refer to the actual effect for accuracy',
              )}
            </Text>
            <Text>
              TIPS2: {t('Click on an element to set its size and display')}
            </Text>
            <Text>TIPS3: {t('Drag elements to adjust their position')}</Text>
          </Card.Content>
        </Card>
      </Modal>
    </Portal>
  );

  const renderButtons = () => (
    <>
      {buttons.map(button => {
        const controlKey = getControlKey(button);
        if (button.name === 'LeftStick' || button.name === 'RightStick') {
          if (!button.show) {
            return null;
          }
          return (
            <Draggable
              x={button.x}
              y={button.y}
              key={controlKey + reloadKey}
              renderSize={100}
              renderColor="white"
              isCircle
              onShortPressRelease={() => {
                setCurrentButton(controlKey);
                setCurrentScale(1);
                setCurrentShow(button.show ?? true);
                setShowButtonModal(true);
              }}
              onDragRelease={(_, __, bounds) => {
                handleDrag(controlKey, bounds.left, bounds.top);
                setReloadKey(Date.now());
              }}
            />
          );
        }
        if (!button.show) {
          return null;
        }
        return (
          <Draggable
            x={button.x}
            y={button.y}
            key={controlKey + reloadKey}
            onShortPressRelease={() => {
              setCurrentButton(controlKey);
              setCurrentScale(button.scale || 1);
              setCurrentShow(button.show ?? true);
              setShowButtonModal(true);
            }}
            onDragRelease={(_, __, bounds) => {
              handleDrag(controlKey, bounds.left, bounds.top);
              setReloadKey(Date.now());
            }}>
            {isCustomTouchPad(button) ? (
              <CustomTouchPad control={button} isEditorPreview />
            ) : isCustomTouchButton(button) ? (
              <CustomTouchButton control={button} isEditorPreview />
            ) : (
              <GamepadButton
                name={button.name}
                width={button.width ?? 50}
                height={button.height ?? 50}
                scale={button.scale ?? 1}
              />
            )}
          </Draggable>
        );
      })}
    </>
  );

  return (
    <Portal>
      <View style={styles.overlay}>
        {renderTipsModal()}
        {renderButtonOptions()}
        {renderPresetsModal()}

        {showGrid && <GridBackground gridSize={20} />}

        <View style={styles.actions}>
          <Button
            mode="contained"
            onPress={handleSave}
            style={styles.actionButton}>
            {t('Save')}
          </Button>
          <Button
            mode="outlined"
            onPress={handleReset}
            style={styles.actionButton}>
            {t('Reset')}
          </Button>
          <Button mode="text" onPress={onCancel} style={styles.actionButton}>
            {t('Cancel')}
          </Button>
        </View>

        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={styles.gridToggle}
            onPress={() => setShowGrid(!showGrid)}>
            <Text style={styles.gridToggleText}>
              {showGrid ? 'Hide Grid' : 'Show Grid'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.addControlButton}
            onPress={handleAddCustomControl}>
            <Text style={styles.addControlText}>+ Add Button</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.addPadButton}
            onPress={handleAddCustomPad}>
            <Text style={styles.addPadText}>+ Add Pad</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.gridToggle}
            onPress={() => setShowPresetsModal(true)}>
            <Text style={styles.gridToggleText}>Presets</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.profileBadge}>
          <Text style={styles.profileText}>
            Profile: {profileName || 'Default'}
          </Text>
          <IconButton
            icon="close"
            onPress={onCancel}
            style={styles.closeButton}
          />
        </View>

        {renderButtons()}
      </View>
    </Portal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    zIndex: 999,
  },
  modal: {
    marginLeft: '16%',
    marginRight: '16%',
  },
  modalCard: {
    backgroundColor: '#141820',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  modalScroll: {
    maxHeight: Dimensions.get('window').height * 0.72,
  },
  sectionLabel: {
    color: '#F3F4F6',
    fontWeight: '600',
    marginBottom: 8,
  },
  labelInput: {
    backgroundColor: '#1E2430',
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  optionChip: {
    minWidth: 44,
    minHeight: 36,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    backgroundColor: '#1E2430',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionChipActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.22)',
    borderColor: '#34D399',
  },
  optionChipText: {
    color: '#E5E7EB',
    fontSize: 12,
    fontWeight: '600',
  },
  optionChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentButton: {
    flex: 1,
    minHeight: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    backgroundColor: '#1E2430',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentButtonActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.22)',
    borderColor: '#34D399',
  },
  segmentText: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  deleteButton: {
    marginTop: 12,
    borderColor: 'rgba(248, 113, 113, 0.6)',
  },
  title: {
    paddingTop: 10,
    paddingBottom: 10,
  },
  divider: {
    marginTop: 10,
  },
  actions: {
    position: 'absolute',
    top: 20,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    zIndex: 1000,
  },
  actionButton: {
    flex: 1,
    marginHorizontal: 8,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 1000,
  },
  gridToggle: {
    backgroundColor: 'rgba(18, 22, 28, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  gridToggleText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  addControlButton: {
    backgroundColor: '#10B981',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  addControlText: {
    color: '#06281E',
    fontWeight: '700',
  },
  addPadButton: {
    backgroundColor: '#1E2430',
    borderWidth: 1,
    borderColor: '#34D399',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  addPadText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  presetList: {
    gap: 10,
  },
  presetButton: {
    marginTop: 4,
  },
  profileBadge: {
    position: 'absolute',
    top: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  profileText: {
    color: '#fff',
  },
  closeButton: {
    marginLeft: 4,
  },
});

export default VirtualGamepadEditor;
