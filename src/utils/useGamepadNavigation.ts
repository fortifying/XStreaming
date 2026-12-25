import {useEffect, useRef, useState} from 'react';
import {
  BackHandler,
  DeviceEventEmitter,
  NativeModules,
  Platform,
} from 'react-native';

export type NavAction =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'select'
  | 'back'
  | 'x'
  | 'y'
  | 'lb'
  | 'rb'
  | 'lt'
  | 'rt'
  | 'menu'
  | 'rstick_up'
  | 'rstick_down';

export type ControllerType = 'xbox' | 'playstation' | 'generic';

export interface GamepadNavHandlers {
  onUp?: () => void;
  onDown?: () => void;
  onLeft?: () => void;
  onRight?: () => void;
  onSelect?: () => void;
  onBack?: () => void;
  onActionX?: () => void;
  onActionY?: () => void;
  onLB?: () => void;
  onRB?: () => void;
  onLT?: () => void;
  onRT?: () => void;
  onMenu?: () => void;
  onRightStickUp?: () => void;
  onRightStickDown?: () => void;
  enabled?: boolean;
  priority?: number;
}

interface HandlerEntry {
  id: number;
  handlersRef: React.MutableRefObject<GamepadNavHandlers>;
  priority: number;
}

let nextHandlerId = 1;
const handlerStack: HandlerEntry[] = [];
let isGlobalListenerAttached = false;
let isBackHandlerAttached = false;
let lastGlobalAction: string | null = null;
let lastGlobalTime: number = 0;
let isNavigationSuspended = false;

export function suspendGamepadNavigation() {
  isNavigationSuspended = true;
}

export function resumeGamepadNavigation() {
  isNavigationSuspended = false;
}

export function isGamepadNavigationSuspended() {
  return isNavigationSuspended;
}

function ensureBackHandlerListener() {
  if (isBackHandlerAttached) return;
  isBackHandlerAttached = true;

  BackHandler.addEventListener('hardwareBackPress', () => {
    if (isNavigationSuspended) return false;

    const activeEntries = handlerStack
      .filter(
        entry =>
          entry.handlersRef.current &&
          entry.handlersRef.current.enabled !== false,
      )
      .sort((a, b) => {
        const pDiff =
          (b.handlersRef.current.priority ?? b.priority) -
          (a.handlersRef.current.priority ?? a.priority);
        if (pDiff !== 0) return pDiff;
        return b.id - a.id;
      });

    if (
      activeEntries.length > 0 &&
      activeEntries[0].handlersRef.current.onBack
    ) {
      activeEntries[0].handlersRef.current.onBack();
      return true;
    }
    return false;
  });
}

function ensureGlobalNavigationListener() {
  if (isGlobalListenerAttached) return;
  isGlobalListenerAttached = true;
  ensureBackHandlerListener();

  DeviceEventEmitter.addListener(
    'onMenuNavigation',
    (data: {action?: NavAction; controllerType?: ControllerType}) => {
      if (isNavigationSuspended) return;
      if (!data || !data.action) return;

      const isSmoothScroll =
        data.action === 'rstick_up' || data.action === 'rstick_down';
      const now = Date.now();
      if (
        data.action === lastGlobalAction &&
        now - lastGlobalTime < (isSmoothScroll ? 45 : 110)
      ) {
        return;
      }
      if (now - lastGlobalTime < (isSmoothScroll ? 30 : 40)) {
        return;
      }
      lastGlobalAction = data.action;
      lastGlobalTime = now;

      // Find all currently enabled handlers and sort by priority DESC, then stack order DESC
      const activeEntries = handlerStack
        .filter(
          entry =>
            entry.handlersRef.current &&
            entry.handlersRef.current.enabled !== false,
        )
        .sort((a, b) => {
          const pDiff =
            (b.handlersRef.current.priority ?? b.priority) -
            (a.handlersRef.current.priority ?? a.priority);
          if (pDiff !== 0) return pDiff;
          return b.id - a.id;
        });

      if (activeEntries.length === 0) return;

      const topEntry = activeEntries[0];
      const handlers = topEntry.handlersRef.current;

      switch (data.action) {
        case 'up':
          handlers.onUp?.();
          break;
        case 'down':
          handlers.onDown?.();
          break;
        case 'left':
          handlers.onLeft?.();
          break;
        case 'right':
          handlers.onRight?.();
          break;
        case 'select':
          handlers.onSelect?.();
          break;
        case 'back':
          handlers.onBack?.();
          break;
        case 'x':
          handlers.onActionX?.();
          break;
        case 'y':
          handlers.onActionY?.();
          break;
        case 'lb':
          handlers.onLB?.();
          break;
        case 'rb':
          handlers.onRB?.();
          break;
        case 'lt':
          handlers.onLT?.();
          break;
        case 'rt':
          handlers.onRT?.();
          break;
        case 'menu':
          handlers.onMenu?.();
          break;
        case 'rstick_up':
          handlers.onRightStickUp?.();
          break;
        case 'rstick_down':
          handlers.onRightStickDown?.();
          break;
      }
    },
  );
}

export function useControllerType(): ControllerType {
  const [controllerType, setControllerType] =
    useState<ControllerType>('xbox');

  useEffect(() => {
    const navSub = DeviceEventEmitter.addListener(
      'onMenuNavigation',
      (data: {controllerType?: ControllerType}) => {
        if (
          data?.controllerType === 'xbox' ||
          data?.controllerType === 'playstation' ||
          data?.controllerType === 'generic'
        ) {
          setControllerType(data.controllerType);
        }
      },
    );
    return () => {
      navSub.remove();
    };
  }, []);

  return controllerType;
}

export function useGamepadConnectedState() {
  const [hasGamepad, setHasGamepad] = useState<boolean>(() => {
    if (Platform.isTV) return true;
    return false;
  });

  useEffect(() => {
    if (Platform.isTV) return;

    if (NativeModules.GamepadManager?.hasGameController) {
      NativeModules.GamepadManager.hasGameController()
        .then((connected: boolean) => {
          if (typeof connected === 'boolean') {
            setHasGamepad(connected);
          }
        })
        .catch(() => {});
    }

    const devSub = DeviceEventEmitter.addListener(
      'onGamepadConnectionChange',
      (data: {hasGamepad?: boolean}) => {
        if (data && typeof data.hasGamepad === 'boolean') {
          setHasGamepad(data.hasGamepad);
        }
      },
    );

    return () => {
      devSub.remove();
    };
  }, []);

  return hasGamepad;
}

export function useGamepadActiveState(initialValue?: boolean) {
  const [isGamepadActive, setIsGamepadActive] = useState<boolean>(() => {
    if (Platform.isTV) return true;
    if (typeof initialValue === 'boolean') return initialValue;
    return false;
  });

  useEffect(() => {
    if (Platform.isTV) return;

    const devSub = DeviceEventEmitter.addListener(
      'onGamepadConnectionChange',
      (data: {hasGamepad?: boolean}) => {
        if (data && data.hasGamepad === false) {
          setIsGamepadActive(false);
        }
      },
    );

    const navSub = DeviceEventEmitter.addListener('onMenuNavigation', () => {
      if (isNavigationSuspended) return;
      setIsGamepadActive(true);
    });

    return () => {
      devSub.remove();
      navSub.remove();
    };
  }, []);

  return [isGamepadActive, setIsGamepadActive] as const;
}

export function useGamepadNavigation(handlers: GamepadNavHandlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    ensureGlobalNavigationListener();

    const entryId = nextHandlerId++;
    const entry: HandlerEntry = {
      id: entryId,
      handlersRef,
      priority: handlers.priority ?? 0,
    };

    handlerStack.push(entry);

    return () => {
      const idx = handlerStack.findIndex(e => e.id === entryId);
      if (idx >= 0) {
        handlerStack.splice(idx, 1);
      }
    };
  }, [handlers.priority]);
}
