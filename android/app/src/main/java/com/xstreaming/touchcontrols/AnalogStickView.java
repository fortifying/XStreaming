package com.xstreaming.touchcontrols;

import android.content.Context;
import android.content.res.TypedArray;
import android.graphics.Canvas;
import android.graphics.Rect;
import android.graphics.drawable.Drawable;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.AttributeSet;
import android.view.MotionEvent;
import androidx.core.content.ContextCompat;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.uimanager.events.RCTEventEmitter;
import com.xstreaming.R;

public class AnalogStickView extends CustomView {

    private float radius = 100f;
    private float handleRadius = 30f;
    private Drawable drawableBase;
    private Drawable drawableHandle;

    private Vector state = new Vector(0f, 0f);
    private StateChangedCallback stateChangedCallback;

    private TouchTracker touchTracker;
    private Vector center;
    private Vector handlePosition = new Vector(0f, 0f);
    private boolean hideVisuals = false;
    private boolean touchpadMode = false;
    private float touchpadSensitivity = 1.0f;
    private long lastTouchpadMoveMs = 0L;
    private long lastTouchpadEmitMs = 0L;
    private float smoothVx = 0f;
    private float smoothVy = 0f;
    private final Handler touchpadIdleHandler = new Handler(Looper.getMainLooper());
    private final Runnable touchpadIdleReset = new Runnable() {
        @Override
        public void run() {
            if (touchpadMode) {
                smoothVx = 0f;
                smoothVy = 0f;
                if (state.x != 0f || state.y != 0f) {
                    lastTouchpadEmitMs = 0L;
                    setState(new Vector(0f, 0f));
                }
            }
        }
    };

    public interface StateChangedCallback {
        void onStateChanged(Vector state);
    }

    public AnalogStickView(Context context) {
        this(context, null);
    }

    public AnalogStickView(Context context, AttributeSet attrs) {
        this(context, attrs, 0);
    }

    public AnalogStickView(Context context, AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
        init(context, attrs);
    }

    private void init(Context context, AttributeSet attrs) {
        if (attrs != null) {
            try {
                TypedArray a = context.getTheme().obtainStyledAttributes(
                        attrs,
                        R.styleable.AnalogStickView,
                        0, 0);

                radius = a.getDimension(R.styleable.AnalogStickView_radius, 100f);
                handleRadius = a.getDimension(R.styleable.AnalogStickView_handleRadius, 30f);
                drawableBase = a.getDrawable(R.styleable.AnalogStickView_drawableBase);
                drawableHandle = a.getDrawable(R.styleable.AnalogStickView_drawableHandle);
                a.recycle();
            } catch (Exception e) {
                setDefaultDrawables();
            }
        } else {
            setDefaultDrawables();
        }

        initTouchTracker();
    }

    private void setDefaultDrawables() {
        try {
            drawableBase = ContextCompat.getDrawable(getContext(), R.drawable.control_analog_stick_base);
            drawableHandle = ContextCompat.getDrawable(getContext(), R.drawable.control_analog_stick_handle);
        } catch (Exception e) {
            createFallbackDrawables();
        }
    }

    private void createFallbackDrawables() {
        android.graphics.drawable.GradientDrawable baseDrawable = new android.graphics.drawable.GradientDrawable();
        baseDrawable.setShape(android.graphics.drawable.GradientDrawable.OVAL);
        baseDrawable.setColor(0x80FFFFFF);
        baseDrawable.setStroke(2, 0xFFFFFFFF);
        drawableBase = baseDrawable;

        android.graphics.drawable.GradientDrawable handleDrawable = new android.graphics.drawable.GradientDrawable();
        handleDrawable.setShape(android.graphics.drawable.GradientDrawable.OVAL);
        handleDrawable.setColor(0xFFFFFFFF);
        handleDrawable.setStroke(1, 0xFFCCCCCC);
        drawableHandle = handleDrawable;
    }

    private void initTouchTracker() {
        touchTracker = new TouchTracker();
        touchTracker.setPositionChangedCallback(new TouchTracker.PositionChangedCallback() {
            @Override
            public void onPositionChanged(Vector position) {
                updateState(position);
            }
        });
    }

    // React Native Properties
    public void setRadius(float radius) {
        this.radius = radius;
        invalidate();
    }

    public void setHandleRadius(float handleRadius) {
        this.handleRadius = handleRadius;
        invalidate();
    }

    public void setHideVisuals(boolean hideVisuals) {
        this.hideVisuals = hideVisuals;
        invalidate();
    }

    public void setTouchpadMode(boolean touchpadMode) {
        this.touchpadMode = touchpadMode;
    }

    public void setTouchpadSensitivity(float sensitivity) {
        this.touchpadSensitivity = Math.max(0.2f, sensitivity);
    }

    public float getRadius() {
        return radius;
    }

    public float getHandleRadius() {
        return handleRadius;
    }

    public void setStateChangedCallback(StateChangedCallback callback) {
        this.stateChangedCallback = callback;
    }

    public Vector getState() {
        return state;
    }

    private void setState(Vector value) {
        this.state = value;
        if (stateChangedCallback != null) {
            stateChangedCallback.onStateChanged(state);
        }
        sendEventToReactNative();
    }

    private void sendEventToReactNative() {
        if (getContext() instanceof ReactContext) {
            ReactContext reactContext = (ReactContext) getContext();
            WritableMap event = Arguments.createMap();
            event.putDouble("x", state.x);
            event.putDouble("y", state.y);

            reactContext.getJSModule(RCTEventEmitter.class).receiveEvent(
                    getId(),
                    "onAnalogStickChange",
                    event
            );
        }
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);

        if (hideVisuals) {
            return;
        }

        if (center != null) {
            float circleRadius = radius + handleRadius;

            if (drawableBase != null) {
                drawableBase.setBounds(
                        (int) (center.x - circleRadius),
                        (int) (center.y - circleRadius),
                        (int) (center.x + circleRadius),
                        (int) (center.y + circleRadius)
                );
                drawableBase.draw(canvas);
            }

            float handleX = center.x + handlePosition.x * radius;
            float handleY = center.y + handlePosition.y * radius;

            if (drawableHandle != null) {
                drawableHandle.setBounds(
                        (int) (handleX - handleRadius),
                        (int) (handleY - handleRadius),
                        (int) (handleX + handleRadius),
                        (int) (handleY + handleRadius)
                );
                drawableHandle.draw(canvas);
            }
        }
    }

    private void updateState(Vector position) {
        if (radius <= 0f) {
            return;
        }

        if (touchpadMode) {
            touchpadIdleHandler.removeCallbacks(touchpadIdleReset);
            if (position == null) {
                center = null;
                smoothVx = 0f;
                smoothVy = 0f;
                lastTouchpadMoveMs = 0L;
                lastTouchpadEmitMs = 0L;
                setState(new Vector(0f, 0f));
                return;
            }
            long now = SystemClock.uptimeMillis();
            if (center == null) {
                center = position;
                smoothVx = 0f;
                smoothVy = 0f;
                lastTouchpadMoveMs = now;
                lastTouchpadEmitMs = 0L;
                setState(new Vector(0f, 0f));
                return;
            }

            float density = Math.max(1f, getResources().getDisplayMetrics().density);
            float dxDp = (position.x - center.x) / density;
            float dyDp = (position.y - center.y) / density;
            center = position;

            long dt = Math.max(4L, Math.min(64L, now - lastTouchpadMoveMs));
            lastTouchpadMoveMs = now;

            float instVx = (dxDp * 16f) / dt;
            float instVy = (dyDp * 16f) / dt;
            float alpha = 0.45f;
            smoothVx = smoothVx * (1f - alpha) + instVx * alpha;
            smoothVy = smoothVy * (1f - alpha) + instVy * alpha;

            float rawX = (smoothVx * touchpadSensitivity) / 18f;
            float rawY = (smoothVy * touchpadSensitivity) / 18f;
            float mag = (float) Math.hypot(rawX, rawY);

            float outX = 0f;
            float outY = 0f;
            if (mag > 0.03f) {
                float scaledMag = Math.min(1f, 0.16f + 0.84f * mag);
                float factor = scaledMag / mag;
                outX = rawX * factor;
                outY = rawY * factor;
            }

            if (now - lastTouchpadEmitMs >= 16L) {
                lastTouchpadEmitMs = now;
                setState(new Vector(outX, outY));
            }
            touchpadIdleHandler.postDelayed(touchpadIdleReset, 45);
            return;
        }

        if (position == null) {
            center = null;
            setState(new Vector(0f, 0f));
            handlePosition = new Vector(0f, 0f);
            invalidate();
            return;
        }

        if (center == null) {
            center = position;
        }

        Vector dir = position.minus(center);
        float length = dir.getLength();
        if (length > 0) {
            float strength = length > radius ? 1.0f : length / radius;
            Vector dirNormalized = dir.divide(length);
            handlePosition = dirNormalized.times(strength);
            Vector dirBoxNormalized;

            if (Math.abs(dirNormalized.x) > Math.abs(dirNormalized.y)) {
                dirBoxNormalized = dirNormalized.divide(Math.abs(dirNormalized.x));
            } else {
                dirBoxNormalized = dirNormalized.divide(Math.abs(dirNormalized.y));
            }
            setState(dirBoxNormalized.times(strength));
        } else {
            handlePosition = new Vector(0f, 0f);
            setState(new Vector(0f, 0f));
        }

        invalidate();
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        touchTracker.touchEvent(event);
        return true;
    }
}
