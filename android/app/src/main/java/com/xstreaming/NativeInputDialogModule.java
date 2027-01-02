package com.xstreaming;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputFilter;
import android.text.InputType;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.UiThreadUtil;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class NativeInputDialogModule extends ReactContextBaseJavaModule {
    private Dialog currentDialog;
    private EditText currentInput;
    private Promise currentPromise;

    private static final int SURFACE_BG = Color.argb(246, 17, 19, 23);
    private static final int SURFACE_BORDER = Color.argb(24, 255, 255, 255);
    private static final int DIVIDER_COLOR = Color.argb(20, 255, 255, 255);
    private static final int TEXT_PRIMARY = Color.parseColor("#F3F4F6");
    private static final int TEXT_SECONDARY = Color.parseColor("#9CA3AF");
    private static final int TEXT_MUTED = Color.parseColor("#6B7280");
    private static final int DANGER_TEXT = Color.parseColor("#E57373");
    private static final int DANGER_FOCUS_STROKE = Color.parseColor("#EF5350");
    private static final int WARN_COLOR = Color.parseColor("#FBBF24");
    private static final int BAD_COLOR = Color.parseColor("#F87171");
    private static final int DEFAULT_ACCENT = Color.parseColor("#3B82F6");

    private static class OptionItem {
        final int originalIndex;
        final String id;
        final String label;
        final String valueText;
        final int iconRes;
        final String category;
        boolean active;

        OptionItem(int originalIndex, String id, String label, String valueText, int iconRes, String category, boolean active) {
            this.originalIndex = originalIndex;
            this.id = id;
            this.label = label;
            this.valueText = valueText;
            this.iconRes = iconRes;
            this.category = category;
            this.active = active;
        }
    }

    private static class NavRow {
        final View primary;
        final View secondary; // non-null for side-by-side shortcut row
        String primaryHint;
        final String secondaryHint;
        final boolean isSlider;

        NavRow(View primary, View secondary, String primaryHint, String secondaryHint, boolean isSlider) {
            this.primary = primary;
            this.secondary = secondary;
            this.primaryHint = primaryHint;
            this.secondaryHint = secondaryHint;
            this.isSlider = isSlider;
        }
    }

    public NativeInputDialogModule(ReactApplicationContext reactContext) {
        super(reactContext);
    }

    @Override
    public String getName() {
        return "NativeInputDialog";
    }

    @ReactMethod
    public void showTextInput(ReadableMap options, Promise promise) {
        UiThreadUtil.runOnUiThread(() -> {
            Activity activity = getCurrentActivity();
            if (activity == null || activity.isFinishing()) {
                promise.reject("NO_ACTIVITY", "Current activity is not available");
                return;
            }

            dismissCurrent("cancel", "");

            String title = getString(options, "title", "");
            String placeholder = getString(options, "placeholder", "");
            String defaultValue = getString(options, "defaultValue", "");
            String confirmText = getString(options, "confirmText", "Confirm");
            String cancelText = getString(options, "cancelText", "Cancel");
            int maxLength = getInt(options, "maxLength", 0);
            int inputScope = getInt(options, "inputScope", 0);

            EditText editText = new EditText(activity);
            editText.setHint(placeholder);
            editText.setText(defaultValue);
            editText.setSelection(defaultValue.length());
            editText.setSingleLine(true);
            editText.setInputType(resolveInputType(inputScope));
            if (maxLength > 0) {
                editText.setFilters(new InputFilter[]{new InputFilter.LengthFilter(maxLength)});
            }

            int pad = dp(activity, 20);
            FrameLayout container = new FrameLayout(activity);
            container.setPadding(pad, dp(activity, 8), pad, 0);
            container.addView(editText, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            ));

            currentPromise = promise;
            currentInput = editText;

            AlertDialog dialog = new AlertDialog.Builder(activity)
                    .setTitle(title)
                    .setView(container)
                    .setNegativeButton(cancelText, (d, which) -> resolveCurrent("cancel", getCurrentText()))
                    .setPositiveButton(confirmText, (d, which) -> resolveCurrent("confirm", getCurrentText()))
                    .create();

            dialog.setOnCancelListener(d -> resolveCurrent("cancel", getCurrentText()));
            dialog.setOnDismissListener(d -> {
                currentDialog = null;
                currentInput = null;
            });

            dialog.setOnShowListener(d -> {
                editText.requestFocus();
                editText.postDelayed(() -> {
                    InputMethodManager imm = (InputMethodManager) activity.getSystemService(Context.INPUT_METHOD_SERVICE);
                    if (imm != null) {
                        imm.showSoftInput(editText, InputMethodManager.SHOW_IMPLICIT);
                    }
                }, 100);
            });

            currentDialog = dialog;
            Window window = dialog.getWindow();
            if (window != null) {
                window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
            }
            dialog.show();
        });
    }

    @ReactMethod
    public void dismiss() {
        UiThreadUtil.runOnUiThread(() -> dismissCurrent("cancel", getCurrentText()));
    }

    @ReactMethod
    public void showOptions(ReadableMap options, Promise promise) {
        UiThreadUtil.runOnUiThread(() -> {
            Activity activity = getCurrentActivity();
            if (activity == null || activity.isFinishing()) {
                promise.reject("NO_ACTIVITY", "Current activity is not available");
                return;
            }

            dismissCurrent("cancel", "");
            currentPromise = promise;
            currentInput = null;

            ReadableArray items = options != null && options.hasKey("items") && !options.isNull("items")
                    ? options.getArray("items")
                    : null;

            if (items == null || items.size() == 0) {
                resolveCurrentOption("cancel", -1, "");
                return;
            }

            final int accentColor = parseColorSafe(getString(options, "accentColor", ""), DEFAULT_ACCENT);
            final int calmAccent = applyAlpha(accentColor, 0.72f);
            final boolean initialGamepadMode = getBoolean(options, "isGamepadMode", false);
            final String appTitle = getString(options, "appTitle", "XStreaming");
            final String sessionPrefix = getString(options, "sessionPrefix", "Session");
            final String remainingPrefix = getString(options, "remainingPrefix", "");
            final String hintSend = getString(options, "hintSend", "Send");
            final String hintVolume = getString(options, "hintVolume", "Adjust volume");
            final String hintShow = getString(options, "hintShow", "Show");
            final String hintHide = getString(options, "hintHide", "Hide");
            final String hintEnable = getString(options, "hintEnable", "Enable");
            final String hintDisable = getString(options, "hintDisable", "Disable");
            final String hintSelect = getString(options, "hintSelect", "Select");
            final String hintRecord = getString(options, "hintRecord", "Record");
            final String hintStop = getString(options, "hintStop", "Stop");
            final String hintCapture = getString(options, "hintCapture", "Capture");
            final String hintBack = getString(options, "hintBack", "Back");
            final boolean isAdPlaying = getBoolean(options, "isAdPlaying", false);
            final String adInProgressLabel = getString(options, "adInProgressLabel", "Ad in progress");

            String headerPlaytime = null;
            Map<String, OptionItem> byId = new LinkedHashMap<>();
            List<OptionItem> parsedItems = new ArrayList<>();

            for (int i = 0; i < items.size(); i++) {
                String id;
                String label;
                String valueText = "";
                String customIcon = "";
                String customCategory = "";
                boolean active = false;

                if (items.getType(i) == com.facebook.react.bridge.ReadableType.Map) {
                    ReadableMap item = items.getMap(i);
                    id = getString(item, "id", String.valueOf(i));
                    label = getString(item, "title", id);
                    valueText = getString(item, "value", "");
                    customIcon = getString(item, "icon", "");
                    customCategory = getString(item, "category", "");
                    active = getBoolean(item, "active", false);
                } else {
                    label = items.getString(i);
                    id = String.valueOf(i);
                }

                if ("playtimeInfo".equals(id)) {
                    headerPlaytime = stripEmojiPrefix(label);
                    continue;
                }

                // Split "Label: Value" for frame interpolation if valueText not passed explicitly
                if ("toggleStreamInputFps".equals(id) && TextUtils.isEmpty(valueText)) {
                    int colon = label.indexOf(':');
                    if (colon > 0 && colon < label.length() - 1) {
                        valueText = label.substring(colon + 1).trim();
                        label = label.substring(0, colon).trim();
                    }
                }

                String category = resolveOptionCategory(id, customCategory);
                int iconRes = resolveOptionIconRes(id, label, customIcon, active);
                OptionItem parsed = new OptionItem(i, id, label, valueText, iconRes, category, active);
                parsedItems.add(parsed);
                byId.put(id, parsed);
            }

            if (parsedItems.isEmpty()) {
                resolveCurrentOption("cancel", -1, "");
                return;
            }

            double rawStartTime = (options != null && options.hasKey("sessionStartTime"))
                    ? options.getDouble("sessionStartTime")
                    : 0;
            long sessionStartTime = (long) rawStartTime;
            final int sessionLimitSeconds = getInt(options, "sessionLimitSeconds", 0);
            final String minLeftLabel = getString(options, "minLeftLabel", "%d min left");
            final String hoursMinLeftLabel = getString(options, "hoursMinLeftLabel", "%dh %dm left");

            if (sessionStartTime <= 0 && headerPlaytime != null) {
                long parsedSec = parseElapsedSeconds(headerPlaytime);
                if (parsedSec >= 0) {
                    sessionStartTime = System.currentTimeMillis() - (parsedSec * 1000L);
                }
            }
            final long finalStartTime = sessionStartTime;

            int screenWidth = activity.getResources().getDisplayMetrics().widthPixels;
            int screenHeight = activity.getResources().getDisplayMetrics().heightPixels;
            boolean isCompactHeight = screenHeight <= dp(activity, 460);
            int rowMinHeight = dp(activity, isCompactHeight ? 34 : 44);
            int rowPadV = dp(activity, isCompactHeight ? 4 : 7);
            int rowLabelSp = isCompactHeight ? 13 : 15;
            int rowIconDp = isCompactHeight ? 17 : 20;
            int panelWidth = Math.max(dp(activity, 268), Math.min(dp(activity, 340), Math.round(screenWidth * 0.34f)));
            if (screenWidth < screenHeight) {
                panelWidth = Math.min(dp(activity, 320), Math.round(screenWidth * 0.82f));
            }

            boolean showAudioGainControl = getBoolean(options, "showAudioGainControl", false);
            int audioGain = Math.max(0, Math.min(10, getInt(options, "audioGain", 1)));
            boolean showPerfOpacityControl = getBoolean(options, "showPerfOpacityControl", false);
            int perfOpacitySteps = Math.max(1, Math.min(10, getInt(options, "perfOpacity", 7)));
            String perfOpacityTitle = getString(options, "perfOpacityTitle", "Opacity");
            final String backLabel = getString(options, "backLabel", "");
            final String focusId = getString(options, "focusId", "");
            final String backAction = TextUtils.isEmpty(backLabel) ? "cancel" : "back";
            final Dialog[] dialogHolder = new Dialog[1];

            final Typeface fontRegular = Typeface.create("sans-serif", Typeface.NORMAL);
            final Typeface fontMedium = Typeface.create("sans-serif-medium", Typeface.NORMAL);

            // Root backdrop (tapping outside closes sidebar)
            FrameLayout root = new FrameLayout(activity);
            root.setLayoutParams(new ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
            ));
            root.setClickable(true);
            root.setFocusable(false);
            root.setOnClickListener(v -> {
                resolveCurrentOption(backAction, -1, "");
                if (dialogHolder[0] != null && dialogHolder[0].isShowing()) {
                    dialogHolder[0].dismiss();
                }
            });

            // Left-docked full-height sidebar panel
            final LinearLayout panel = new LinearLayout(activity);
            panel.setOrientation(LinearLayout.VERTICAL);
            panel.setClickable(true);
            panel.setFocusable(false);
            panel.setBackgroundColor(SURFACE_BG);

            // Safe-area inset support
            final int basePadH = dp(activity, 14);
            final int basePadV = dp(activity, isCompactHeight ? 8 : 12);
            panel.setPadding(basePadH, basePadV, basePadH, basePadV);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                panel.setOnApplyWindowInsetsListener((v, insets) -> {
                    android.graphics.Insets cutout = insets.getInsets(
                            WindowInsets.Type.displayCutout()
                    );
                    v.setPadding(
                            basePadH + cutout.left,
                            basePadV,
                            basePadH,
                            basePadV
                    );
                    return insets;
                });
            }

            // Wrapper holding sidebar + 1dp subtle right divider
            LinearLayout panelShell = new LinearLayout(activity);
            panelShell.setOrientation(LinearLayout.HORIZONTAL);
            panelShell.addView(panel, new LinearLayout.LayoutParams(
                    panelWidth,
                    ViewGroup.LayoutParams.MATCH_PARENT
            ));
            View rightBorder = new View(activity);
            rightBorder.setBackgroundColor(SURFACE_BORDER);
            panelShell.addView(rightBorder, new LinearLayout.LayoutParams(
                    dp(activity, 1),
                    ViewGroup.LayoutParams.MATCH_PARENT
            ));

            FrameLayout.LayoutParams shellParams = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    Gravity.START
            );
            root.addView(panelShell, shellParams);

            // =================================================================
            // 1. HEADER: XStreaming (left-aligned, tap outside to dismiss)
            // =================================================================
            LinearLayout headerTop = new LinearLayout(activity);
            headerTop.setOrientation(LinearLayout.HORIZONTAL);
            headerTop.setGravity(Gravity.CENTER_VERTICAL);
            headerTop.setPadding(dp(activity, 8), dp(activity, 2), dp(activity, 8), 0);

            if (!TextUtils.isEmpty(backLabel)) {
                TextView backBtn = new TextView(activity);
                backBtn.setText("‹  " + backLabel);
                backBtn.setTextColor(accentColor);
                backBtn.setTextSize(14);
                backBtn.setTypeface(fontMedium);
                backBtn.setSingleLine(true);
                backBtn.setPadding(0, 0, dp(activity, 10), 0);
                backBtn.setGravity(Gravity.CENTER_VERTICAL);
                backBtn.setOnClickListener(v -> {
                    resolveCurrentOption("back", -1, "");
                    if (dialogHolder[0] != null && dialogHolder[0].isShowing()) {
                        dialogHolder[0].dismiss();
                    }
                });
                headerTop.addView(backBtn, new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                ));
            }

            TextView titleText = new TextView(activity);
            titleText.setText(appTitle);
            titleText.setTextColor(TEXT_PRIMARY);
            titleText.setTextSize(14);
            titleText.setTypeface(fontMedium);
            titleText.setSingleLine(true);
            titleText.setEllipsize(TextUtils.TruncateAt.END);
            headerTop.addView(titleText, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            ));

            final Runnable[] pageTimerHolder = new Runnable[1];
            final TextView durationText = new TextView(activity);
            if (TextUtils.isEmpty(backLabel) && (isAdPlaying || finalStartTime > 0 || headerPlaytime != null)) {
                durationText.setTextColor(TEXT_SECONDARY);
                durationText.setTextSize(11);
                durationText.setTypeface(fontRegular);
                durationText.setSingleLine(true);
                durationText.setEllipsize(TextUtils.TruncateAt.END);
                durationText.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
                applyTabularNums(durationText);

                LinearLayout.LayoutParams dtParams = new LinearLayout.LayoutParams(
                        0,
                        ViewGroup.LayoutParams.WRAP_CONTENT,
                        1f
                );
                dtParams.leftMargin = dp(activity, 8);
                headerTop.addView(durationText, dtParams);

                if (isAdPlaying) {
                    durationText.setText(adInProgressLabel);
                    durationText.setTextColor(WARN_COLOR);
                } else if (finalStartTime > 0) {
                    final Runnable pageTimerRunnable = new Runnable() {
                        @Override
                        public void run() {
                            if (dialogHolder[0] != null && !dialogHolder[0].isShowing()) {
                                return;
                            }
                            long elapsed = Math.max(0, (System.currentTimeMillis() - finalStartTime) / 1000);
                            String elapsedStr = formatDuration(elapsed);
                            if (sessionLimitSeconds > 0) {
                                long remaining = Math.max(0, sessionLimitSeconds - elapsed);
                                int remainingMinutes = (int) Math.max(0, Math.ceil(remaining / 60.0));
                                String leftStr = formatRemainingString(remainingMinutes, minLeftLabel, hoursMinLeftLabel);
                                if (!TextUtils.isEmpty(leftStr)) {
                                    durationText.setText(elapsedStr + " · " + leftStr);
                                } else {
                                    durationText.setText(elapsedStr);
                                }
                                durationText.setTextColor(remainingMinutes <= 5 ? WARN_COLOR : TEXT_SECONDARY);
                            } else {
                                durationText.setText(sessionPrefix + " " + elapsedStr);
                                durationText.setTextColor(TEXT_SECONDARY);
                            }
                            durationText.removeCallbacks(this);
                            durationText.postDelayed(this, 1000);
                        }
                    };
                    pageTimerHolder[0] = pageTimerRunnable;
                } else if (headerPlaytime != null) {
                    durationText.setText(headerPlaytime);
                }
            }

            LinearLayout.LayoutParams htParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            );
            htParams.bottomMargin = dp(activity, isCompactHeight ? 4 : 8);
            panel.addView(headerTop, htParams);

            // =================================================================
            // 2. SCROLLABLE BODY (keeps header & footer pinned on short screens)
            // =================================================================
            final ScrollView scrollView = new ScrollView(activity) {
                @Override
                public boolean executeKeyEvent(KeyEvent event) {
                    return false;
                }
            };
            scrollView.setFocusable(false);
            scrollView.setFocusableInTouchMode(false);
            scrollView.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            scrollView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            scrollView.setVerticalScrollBarEnabled(false);

            LinearLayout body = new LinearLayout(activity);
            body.setOrientation(LinearLayout.VERTICAL);
            scrollView.addView(body, new ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            ));

            LinearLayout.LayoutParams scrollParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    0,
                    1f
            );
            panel.addView(scrollView, scrollParams);

            final List<NavRow> navRows = new ArrayList<>();
            final Runnable[] updateFooterForFocus = new Runnable[1];
            View nexusViewRef = null;

            // -----------------------------------------------------------------
            // 2a. Volume row (Speaker + SeekBar + Multiplier)
            // -----------------------------------------------------------------
            final SeekBar finalAudioGainSlider;
            final TextView finalAudioGainLabel;
            if (showAudioGainControl) {
                LinearLayout volumeRow = new LinearLayout(activity);
                volumeRow.setOrientation(LinearLayout.HORIZONTAL);
                volumeRow.setGravity(Gravity.CENTER_VERTICAL);
                volumeRow.setPadding(dp(activity, 8), rowPadV, dp(activity, 8), rowPadV);
                volumeRow.setMinimumHeight(rowMinHeight);
                volumeRow.setFocusable(true);
                volumeRow.setFocusableInTouchMode(true);
                volumeRow.setClickable(true);
                volumeRow.setBackground(createRowBackground(activity, accentColor, false));

                ImageView speakerIcon = new ImageView(activity);
                speakerIcon.setImageResource(R.drawable.ic_bs_volume);
                speakerIcon.setColorFilter(TEXT_SECONDARY);
                LinearLayout.LayoutParams spParams = new LinearLayout.LayoutParams(
                        dp(activity, rowIconDp),
                        dp(activity, rowIconDp)
                );
                spParams.rightMargin = dp(activity, 8);
                volumeRow.addView(speakerIcon, spParams);

                SeekBar slider = new SeekBar(activity);
                slider.setMax(10);
                slider.setProgress(audioGain);
                slider.setFocusable(false);
                slider.setProgressTintList(ColorStateList.valueOf(calmAccent));
                slider.setProgressBackgroundTintList(ColorStateList.valueOf(Color.argb(46, 255, 255, 255)));
                slider.setThumbTintList(ColorStateList.valueOf(TEXT_PRIMARY));

                TextView multLabel = new TextView(activity);
                multLabel.setText(audioGain + "×");
                multLabel.setTextColor(TEXT_SECONDARY);
                multLabel.setTextSize(13);
                multLabel.setTypeface(fontMedium);
                multLabel.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
                applyTabularNums(multLabel);

                slider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                    @Override
                    public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                        int nextGain = Math.max(0, Math.min(10, progress));
                        multLabel.setText(nextGain + "×");
                        if (fromUser) {
                            emitAudioGainChange(nextGain);
                        }
                    }

                    @Override
                    public void onStartTrackingTouch(SeekBar seekBar) {}

                    @Override
                    public void onStopTrackingTouch(SeekBar seekBar) {}
                });

                LinearLayout.LayoutParams slParams = new LinearLayout.LayoutParams(
                        0,
                        dp(activity, 28),
                        1f
                );
                slParams.rightMargin = dp(activity, 8);
                volumeRow.addView(slider, slParams);

                volumeRow.addView(multLabel, new LinearLayout.LayoutParams(
                        dp(activity, 30),
                        ViewGroup.LayoutParams.WRAP_CONTENT
                ));

                LinearLayout.LayoutParams vrParams = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                );
                vrParams.bottomMargin = dp(activity, isCompactHeight ? 3 : 8);
                body.addView(volumeRow, vrParams);

                navRows.add(new NavRow(volumeRow, null, hintVolume, null, true));
                finalAudioGainSlider = slider;
                finalAudioGainLabel = multLabel;
            } else {
                finalAudioGainSlider = null;
                finalAudioGainLabel = null;
            }

            // -----------------------------------------------------------------
            // 2a-2. Performance opacity row (Label + % + SeekBar, live)
            // -----------------------------------------------------------------
            final SeekBar finalPerfOpacitySlider;
            final TextView finalPerfOpacityLabel;
            if (showPerfOpacityControl) {
                LinearLayout opacityRow = new LinearLayout(activity);
                opacityRow.setOrientation(LinearLayout.VERTICAL);
                opacityRow.setPadding(dp(activity, 8), rowPadV, dp(activity, 8), rowPadV);
                opacityRow.setMinimumHeight(rowMinHeight);
                opacityRow.setFocusable(true);
                opacityRow.setFocusableInTouchMode(true);
                opacityRow.setClickable(true);
                opacityRow.setTag("perfOpacity");
                opacityRow.setBackground(createRowBackground(activity, accentColor, false));

                LinearLayout topLine = new LinearLayout(activity);
                topLine.setOrientation(LinearLayout.HORIZONTAL);
                topLine.setGravity(Gravity.CENTER_VERTICAL);

                TextView opTitleView = new TextView(activity);
                opTitleView.setText(perfOpacityTitle);
                opTitleView.setTextColor(TEXT_PRIMARY);
                opTitleView.setTextSize(rowLabelSp);
                opTitleView.setTypeface(fontRegular);
                opTitleView.setSingleLine(true);
                opTitleView.setEllipsize(TextUtils.TruncateAt.END);
                topLine.addView(opTitleView, new LinearLayout.LayoutParams(
                        0,
                        ViewGroup.LayoutParams.WRAP_CONTENT,
                        1f
                ));

                TextView opValLabel = new TextView(activity);
                opValLabel.setText((perfOpacitySteps * 10) + "%");
                opValLabel.setTextColor(TEXT_SECONDARY);
                opValLabel.setTextSize(13);
                opValLabel.setTypeface(fontMedium);
                opValLabel.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
                applyTabularNums(opValLabel);
                LinearLayout.LayoutParams ovp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                );
                ovp.leftMargin = dp(activity, 8);
                topLine.addView(opValLabel, ovp);

                opacityRow.addView(topLine, new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                ));

                SeekBar opSlider = new SeekBar(activity);
                opSlider.setMax(9);
                opSlider.setProgress(perfOpacitySteps - 1);
                opSlider.setFocusable(false);
                opSlider.setProgressTintList(ColorStateList.valueOf(calmAccent));
                opSlider.setProgressBackgroundTintList(ColorStateList.valueOf(Color.argb(46, 255, 255, 255)));
                opSlider.setThumbTintList(ColorStateList.valueOf(TEXT_PRIMARY));

                opSlider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                    @Override
                    public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                        int step = Math.max(1, Math.min(10, progress + 1));
                        opValLabel.setText((step * 10) + "%");
                        if (fromUser) {
                            emitPerfOpacityChange(step / 10.0);
                        }
                    }

                    @Override
                    public void onStartTrackingTouch(SeekBar seekBar) {}

                    @Override
                    public void onStopTrackingTouch(SeekBar seekBar) {}
                });

                LinearLayout.LayoutParams oslParams = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        dp(activity, 26)
                );
                oslParams.topMargin = dp(activity, 2);
                opacityRow.addView(opSlider, oslParams);

                LinearLayout.LayoutParams orParams = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                );
                orParams.bottomMargin = dp(activity, isCompactHeight ? 2 : 4);
                body.addView(opacityRow, orParams);
                addSectionDivider(activity, body, isCompactHeight ? 3 : 6);

                navRows.add(new NavRow(opacityRow, null, perfOpacityTitle, null, true));
                finalPerfOpacitySlider = opSlider;
                finalPerfOpacityLabel = opValLabel;
            } else {
                finalPerfOpacitySlider = null;
                finalPerfOpacityLabel = null;
            }

            // -----------------------------------------------------------------
            // 2b. Core Controls: Nexus, Performance (+inline chip), FSR,
            //     Frame Gen, Virtual Gamepad (+inline chip), Mic, Text
            // -----------------------------------------------------------------
            String[] coreOrder = new String[]{
                    "pressNexus",
                    "togglePerformance",
                    "imageEnhancement",
                    "framegenOptions",
                    "toggleStreamInputFps",
                    "toggleVirtualGamepad",
                    "toggleMicrophone",
                    "longPressNexus",
                    "sendText"
            };

            List<OptionItem> renderedIds = new ArrayList<>();
            for (String id : coreOrder) {
                OptionItem item = byId.get(id);
                if (item == null) {
                    continue;
                }
                renderedIds.add(item);

                boolean isToggle = "togglePerformance".equals(id)
                        || "toggleVirtualGamepad".equals(id)
                        || "toggleMicrophone".equals(id);
                boolean hasSubmenu = "toggleStreamInputFps".equals(id)
                        || "framegenOptions".equals(id)
                        || "lsfgAdvanced".equals(id)
                        || "lsfgPreset".equals(id)
                        || "imageEnhancement".equals(id);

                OptionItem inlineChild = null;
                if ("togglePerformance".equals(id)) {
                    inlineChild = byId.get("performanceOptions");
                } else if ("toggleVirtualGamepad".equals(id)) {
                    inlineChild = byId.get("editVirtualGamepad");
                }

                View row = createSidebarRow(
                        activity,
                        item,
                        accentColor,
                        calmAccent,
                        fontRegular,
                        fontMedium,
                        rowMinHeight,
                        rowPadV,
                        rowLabelSp,
                        rowIconDp,
                        isToggle,
                        hasSubmenu,
                        false,
                        () -> {
                            resolveCurrentOption("select", item.originalIndex, item.id);
                            if (dialogHolder[0] != null && dialogHolder[0].isShowing()) {
                                dialogHolder[0].dismiss();
                            }
                        }
                );
                row.setTag(item.id);

                String hintLabel = hintSelect;
                if ("pressNexus".equals(id) || "longPressNexus".equals(id)) {
                    hintLabel = hintSend;
                } else if ("togglePerformance".equals(id)) {
                    hintLabel = item.active ? hintHide : hintShow;
                } else if ("toggleVirtualGamepad".equals(id) || "toggleMicrophone".equals(id)) {
                    hintLabel = item.active ? hintDisable : hintEnable;
                }

                LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                );
                rp.bottomMargin = dp(activity, isCompactHeight ? 1 : 2);

                if (inlineChild != null) {
                    final OptionItem childItem = inlineChild;
                    renderedIds.add(childItem);

                    LinearLayout splitContainer = new LinearLayout(activity);
                    splitContainer.setOrientation(LinearLayout.HORIZONTAL);
                    splitContainer.setGravity(Gravity.CENTER_VERTICAL);

                    splitContainer.addView(row, new LinearLayout.LayoutParams(
                            0,
                            ViewGroup.LayoutParams.WRAP_CONTENT,
                            1f
                    ));

                    String chipText = !TextUtils.isEmpty(childItem.valueText)
                            ? childItem.valueText
                            : childItem.label;
                    boolean showChevron = "performanceOptions".equals(childItem.id);
                    View chipBtn = createInlineChipButton(
                            activity,
                            showChevron ? (chipText + " ›") : chipText,
                            accentColor,
                            fontMedium,
                            rowMinHeight,
                            () -> {
                                resolveCurrentOption("select", childItem.originalIndex, childItem.id);
                                if (dialogHolder[0] != null && dialogHolder[0].isShowing()) {
                                    dialogHolder[0].dismiss();
                                }
                            }
                    );
                    chipBtn.setTag(childItem.id);
                    LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.WRAP_CONTENT,
                            ViewGroup.LayoutParams.WRAP_CONTENT
                    );
                    cp.leftMargin = dp(activity, 4);
                    splitContainer.addView(chipBtn, cp);

                    body.addView(splitContainer, rp);
                    navRows.add(new NavRow(row, chipBtn, hintLabel, hintSelect, false));
                } else {
                    body.addView(row, rp);
                    navRows.add(new NavRow(row, null, hintLabel, null, false));
                }

                if ("pressNexus".equals(id)) {
                    nexusViewRef = row;
                }
            }

            // -----------------------------------------------------------------
            // 2c. Capture Shortcuts: Record + Screenshot (side-by-side)
            // -----------------------------------------------------------------
            OptionItem recItem = byId.get("toggleRecording");
            OptionItem shotItem = byId.get("takeScreenshot");
            if (recItem != null || shotItem != null) {
                addSectionSpacer(activity, body, isCompactHeight ? 4 : 8);
                boolean stackVertically = panelWidth < dp(activity, 250);

                if (recItem != null && shotItem != null && !stackVertically) {
                    LinearLayout shortcutRow = new LinearLayout(activity);
                    shortcutRow.setOrientation(LinearLayout.HORIZONTAL);
                    shortcutRow.setGravity(Gravity.CENTER_VERTICAL);
                    GradientDrawable shortcutBg = new GradientDrawable();
                    shortcutBg.setCornerRadius(dp(activity, 8));
                    shortcutBg.setColor(Color.argb(10, 255, 255, 255));
                    shortcutRow.setBackground(shortcutBg);

                    View recBtn = createShortcutButton(
                            activity,
                            recItem,
                            accentColor,
                            fontRegular,
                            rowMinHeight,
                            rowPadV,
                            recItem.active,
                            () -> {
                                resolveCurrentOption("select", recItem.originalIndex, recItem.id);
                                if (dialogHolder[0] != null && dialogHolder[0].isShowing()) {
                                    dialogHolder[0].dismiss();
                                }
                            }
                    );
                    recBtn.setTag(recItem.id);
                    View shotBtn = createShortcutButton(
                            activity,
                            shotItem,
                            accentColor,
                            fontRegular,
                            rowMinHeight,
                            rowPadV,
                            false,
                            () -> {
                                resolveCurrentOption("select", shotItem.originalIndex, shotItem.id);
                                if (dialogHolder[0] != null && dialogHolder[0].isShowing()) {
                                    dialogHolder[0].dismiss();
                                }
                            }
                    );
                    shotBtn.setTag(shotItem.id);

                    shortcutRow.addView(recBtn, new LinearLayout.LayoutParams(
                            0,
                            ViewGroup.LayoutParams.WRAP_CONTENT,
                            1f
                    ));

                    View vDiv = new View(activity);
                    vDiv.setBackgroundColor(DIVIDER_COLOR);
                    LinearLayout.LayoutParams vdParams = new LinearLayout.LayoutParams(
                            dp(activity, 1),
                            dp(activity, 22)
                    );
                    vdParams.leftMargin = dp(activity, 4);
                    vdParams.rightMargin = dp(activity, 4);
                    shortcutRow.addView(vDiv, vdParams);

                    shortcutRow.addView(shotBtn, new LinearLayout.LayoutParams(
                            0,
                            ViewGroup.LayoutParams.WRAP_CONTENT,
                            1f
                    ));

                    body.addView(shortcutRow, new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.WRAP_CONTENT
                    ));

                    navRows.add(new NavRow(
                            recBtn,
                            shotBtn,
                            recItem.active ? hintStop : hintRecord,
                            hintCapture,
                            false
                    ));
                } else {
                    if (recItem != null) {
                        View row = createSidebarRow(activity, recItem, accentColor, calmAccent, fontRegular, fontMedium, rowMinHeight, rowPadV, rowLabelSp, rowIconDp, false, false, false, () -> {
                            resolveCurrentOption("select", recItem.originalIndex, recItem.id);
                            if (dialogHolder[0] != null && dialogHolder[0].isShowing()) {
                                dialogHolder[0].dismiss();
                            }
                        });
                        row.setTag(recItem.id);
                        body.addView(row, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                        navRows.add(new NavRow(row, null, recItem.active ? hintStop : hintRecord, null, false));
                    }
                    if (shotItem != null) {
                        View row = createSidebarRow(activity, shotItem, accentColor, calmAccent, fontRegular, fontMedium, rowMinHeight, rowPadV, rowLabelSp, rowIconDp, false, false, false, () -> {
                            resolveCurrentOption("select", shotItem.originalIndex, shotItem.id);
                            if (dialogHolder[0] != null && dialogHolder[0].isShowing()) {
                                dialogHolder[0].dismiss();
                            }
                        });
                        row.setTag(shotItem.id);
                        body.addView(row, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                        navRows.add(new NavRow(row, null, hintCapture, null, false));
                    }
                }
                renderedIds.add(recItem);
                renderedIds.add(shotItem);
            }

            // -----------------------------------------------------------------
            // 2d. Session / Exit Group (Save & Exit separated from Disconnect)
            // -----------------------------------------------------------------
            List<OptionItem> sessionItems = new ArrayList<>();
            List<OptionItem> dangerItems = new ArrayList<>();
            for (OptionItem it : parsedItems) {
                if (renderedIds.contains(it)) {
                    continue;
                }
                if ("danger".equals(it.category)) {
                    dangerItems.add(it);
                } else {
                    sessionItems.add(it);
                }
            }

            if (!sessionItems.isEmpty() || !dangerItems.isEmpty()) {
                if (!renderedIds.isEmpty()) {
                    addSectionDivider(activity, body, isCompactHeight ? 5 : 9);
                }
                for (OptionItem it : sessionItems) {
                    boolean isSubToggle = it.id != null && it.id.startsWith("perfMetric_");
                    boolean isSubMenu = "framegenOptions".equals(it.id)
                            || "lsfgAdvanced".equals(it.id)
                            || "lsfgPreset".equals(it.id)
                            || "imageEnhancement".equals(it.id);
                    final View[] rowHolder = new View[1];
                    final NavRow[] navHolder = new NavRow[1];
                    View row = createSidebarRow(activity, it, accentColor, calmAccent, fontRegular, fontMedium, rowMinHeight, rowPadV, rowLabelSp, rowIconDp, isSubToggle, isSubMenu, false, () -> {
                        if (isSubToggle) {
                            it.active = !it.active;
                            if (rowHolder[0] != null) {
                                View sw = rowHolder[0].findViewWithTag("toggle_switch");
                                updateToggleSwitch(sw, it.active, calmAccent);
                            }
                            if (navHolder[0] != null) {
                                navHolder[0].primaryHint = it.active ? hintDisable : hintEnable;
                                if (updateFooterForFocus[0] != null) {
                                    updateFooterForFocus[0].run();
                                }
                            }
                            emitPerfMetricToggle(it.id, it.active);
                        } else {
                            resolveCurrentOption("select", it.originalIndex, it.id);
                            if (dialogHolder[0] != null && dialogHolder[0].isShowing()) {
                                dialogHolder[0].dismiss();
                            }
                        }
                    });
                    rowHolder[0] = row;
                    row.setTag(it.id);
                    LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.WRAP_CONTENT
                    );
                    rp.bottomMargin = dp(activity, isCompactHeight ? 1 : 2);
                    body.addView(row, rp);
                    String subHint = isSubToggle
                            ? (it.active ? hintDisable : hintEnable)
                            : hintSelect;
                    NavRow navRow = new NavRow(row, null, subHint, null, false);
                    navHolder[0] = navRow;
                    navRows.add(navRow);
                }
                for (OptionItem it : dangerItems) {
                    View row = createSidebarRow(activity, it, accentColor, calmAccent, fontRegular, fontMedium, rowMinHeight, rowPadV, rowLabelSp, rowIconDp, false, false, true, () -> {
                        resolveCurrentOption("select", it.originalIndex, it.id);
                        if (dialogHolder[0] != null && dialogHolder[0].isShowing()) {
                            dialogHolder[0].dismiss();
                        }
                    });
                    row.setTag(it.id);
                    body.addView(row, new LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.WRAP_CONTENT
                    ));
                    navRows.add(new NavRow(row, null, hintSelect, null, false));
                }
            }

            // =================================================================
            // 3. CONTEXTUAL GAMEPAD FOOTER (hidden when opened via touch)
            // =================================================================
            final LinearLayout footer = new LinearLayout(activity);
            footer.setOrientation(LinearLayout.HORIZONTAL);
            footer.setGravity(Gravity.CENTER_VERTICAL);
            footer.setPadding(0, dp(activity, isCompactHeight ? 6 : 10), 0, 0);

            View footerDivider = new View(activity);
            footerDivider.setBackgroundColor(DIVIDER_COLOR);

            final TextView primaryKeyBadge = createKeycap(activity, "A", fontMedium);
            final TextView primaryHintText = new TextView(activity);
            primaryHintText.setText(hintSend);
            primaryHintText.setTextColor(TEXT_SECONDARY);
            primaryHintText.setTextSize(12);
            primaryHintText.setTypeface(fontRegular);
            primaryHintText.setSingleLine(true);

            final TextView backKeyBadge = createKeycap(activity, "B", fontMedium);
            final TextView backHintText = new TextView(activity);
            backHintText.setText(hintBack);
            backHintText.setTextColor(TEXT_SECONDARY);
            backHintText.setTextSize(12);
            backHintText.setTypeface(fontRegular);
            backHintText.setSingleLine(true);

            LinearLayout.LayoutParams pkParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    dp(activity, 18)
            );
            pkParams.rightMargin = dp(activity, 6);
            footer.addView(primaryKeyBadge, pkParams);

            LinearLayout.LayoutParams phParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            );
            phParams.rightMargin = dp(activity, 14);
            footer.addView(primaryHintText, phParams);

            LinearLayout.LayoutParams bkParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    dp(activity, 18)
            );
            bkParams.rightMargin = dp(activity, 6);
            footer.addView(backKeyBadge, bkParams);
            footer.addView(backHintText);

            final LinearLayout footerContainer = new LinearLayout(activity);
            footerContainer.setOrientation(LinearLayout.VERTICAL);
            LinearLayout.LayoutParams fdParams = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    dp(activity, 1)
            );
            fdParams.topMargin = dp(activity, isCompactHeight ? 4 : 8);
            footerContainer.addView(footerDivider, fdParams);
            footerContainer.addView(footer, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            ));
            footerContainer.setVisibility(initialGamepadMode ? View.VISIBLE : View.GONE);
            panel.addView(footerContainer, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            ));

            // Helper to update footer hint & auto-scroll when focus changes
            final View[] lastFocusedView = new View[1];
            updateFooterForFocus[0] = () -> {
                View cur = lastFocusedView[0];
                if (cur == null) {
                    return;
                }
                for (NavRow r : navRows) {
                    if (cur == r.primary) {
                        if (r.isSlider) {
                            primaryKeyBadge.setText("← →");
                            primaryHintText.setText(r.primaryHint);
                        } else {
                            primaryKeyBadge.setText("A");
                            primaryHintText.setText(r.primaryHint);
                        }
                        break;
                    } else if (r.secondary != null && cur == r.secondary) {
                        primaryKeyBadge.setText("A");
                        primaryHintText.setText(r.secondaryHint);
                        break;
                    }
                }
            };

            for (NavRow r : navRows) {
                View.OnFocusChangeListener fl = (v, hasFocus) -> {
                    if (hasFocus) {
                        lastFocusedView[0] = v;
                        updateFooterForFocus[0].run();
                        v.post(() -> {
                            android.graphics.Rect rect = new android.graphics.Rect(0, 0, v.getWidth(), v.getHeight());
                            v.requestRectangleOnScreen(rect, false);
                        });
                    }
                };
                r.primary.setOnFocusChangeListener(fl);
                if (r.secondary != null) {
                    r.secondary.setOnFocusChangeListener(fl);
                }
            }

            // =================================================================
            // 4. DIALOG + SLIDE-IN ANIMATION + GAMEPAD / STICK / KEYBOARD INPUT
            // =================================================================
            final int finalPanelWidth = panelWidth;
            final View initialFocusTarget = nexusViewRef != null
                    ? nexusViewRef
                    : (!navRows.isEmpty() ? navRows.get(0).primary : null);

            final long[] lastStickMoveTime = new long[]{0L};

            Dialog dialog = new Dialog(activity) {
                @Override
                public boolean dispatchTouchEvent(MotionEvent ev) {
                    if (ev.getActionMasked() == MotionEvent.ACTION_DOWN) {
                        if (footerContainer.getVisibility() == View.VISIBLE) {
                            footerContainer.setVisibility(View.GONE);
                        }
                        View cur = getCurrentFocus();
                        if (cur != null) {
                            cur.clearFocus();
                        }
                    }
                    return super.dispatchTouchEvent(ev);
                }

                @Override
                public boolean dispatchGenericMotionEvent(MotionEvent ev) {
                    if ((ev.getSource() & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK
                            && ev.getAction() == MotionEvent.ACTION_MOVE) {
                        long now = System.currentTimeMillis();
                        if (now - lastStickMoveTime[0] < 160) {
                            return true;
                        }
                        float axisY = ev.getAxisValue(MotionEvent.AXIS_Y);
                        float hatY = ev.getAxisValue(MotionEvent.AXIS_HAT_Y);
                        float axisX = ev.getAxisValue(MotionEvent.AXIS_X);
                        float hatX = ev.getAxisValue(MotionEvent.AXIS_HAT_X);
                        float y = Math.abs(hatY) > Math.abs(axisY) ? hatY : axisY;
                        float x = Math.abs(hatX) > Math.abs(axisX) ? hatX : axisX;

                        int synthKey = -1;
                        if (Math.abs(y) >= 0.55f && Math.abs(y) >= Math.abs(x)) {
                            synthKey = y > 0 ? KeyEvent.KEYCODE_DPAD_DOWN : KeyEvent.KEYCODE_DPAD_UP;
                        } else if (Math.abs(x) >= 0.55f) {
                            synthKey = x > 0 ? KeyEvent.KEYCODE_DPAD_RIGHT : KeyEvent.KEYCODE_DPAD_LEFT;
                        }
                        if (synthKey != -1) {
                            lastStickMoveTime[0] = now;
                            dispatchKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, synthKey));
                        }
                        return true;
                    }
                    return super.dispatchGenericMotionEvent(ev);
                }
            };
            dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
            dialog.setContentView(root);
            dialogHolder[0] = dialog;
            currentDialog = dialog;

            Window window = dialog.getWindow();
            if (window != null) {
                window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
                window.setWindowAnimations(0);
                WindowManager.LayoutParams params = window.getAttributes();
                params.width = WindowManager.LayoutParams.MATCH_PARENT;
                params.height = WindowManager.LayoutParams.MATCH_PARENT;
                params.dimAmount = 0.38f;
                params.gravity = Gravity.START;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    params.layoutInDisplayCutoutMode =
                            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                }
                window.setAttributes(params);
                window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
                window.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
                window.addFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
            }

            final Runnable thisPageTimer = pageTimerHolder[0];
            dialog.setOnCancelListener(d -> resolveCurrentOption(backAction, -1, ""));
            dialog.setOnDismissListener(d -> {
                if (thisPageTimer != null) {
                    durationText.removeCallbacks(thisPageTimer);
                }
                if (currentDialog == dialog) {
                    currentDialog = null;
                }
            });

            dialog.setOnShowListener(d -> {
                if (thisPageTimer != null) {
                    thisPageTimer.run();
                }
                if (initialGamepadMode) {
                    View target = !TextUtils.isEmpty(focusId)
                            ? panel.findViewWithTag(focusId)
                            : null;
                    if (target == null) {
                        target = initialFocusTarget;
                    }
                    if (target != null) {
                        target.requestFocus();
                    }
                }
                // Respect system reduced-motion setting
                float animScale = 1f;
                try {
                    animScale = Settings.Global.getFloat(
                            activity.getContentResolver(),
                            Settings.Global.ANIMATOR_DURATION_SCALE,
                            1f
                    );
                } catch (Exception ignored) {}

                if (animScale > 0f) {
                    panelShell.setLayerType(View.LAYER_TYPE_HARDWARE, null);
                    panelShell.setTranslationX(-finalPanelWidth);
                    panelShell.setAlpha(0f);
                    AnimatorSet set = new AnimatorSet();
                    ObjectAnimator tx = ObjectAnimator.ofFloat(panelShell, View.TRANSLATION_X, -finalPanelWidth, 0f);
                    ObjectAnimator alpha = ObjectAnimator.ofFloat(panelShell, View.ALPHA, 0f, 1f);
                    set.playTogether(tx, alpha);
                    set.setDuration(180);
                    set.setInterpolator(new DecelerateInterpolator());
                    set.addListener(new AnimatorListenerAdapter() {
                        @Override
                        public void onAnimationEnd(Animator animation) {
                            panelShell.setLayerType(View.LAYER_TYPE_NONE, null);
                        }

                        @Override
                        public void onAnimationCancel(Animator animation) {
                            panelShell.setLayerType(View.LAYER_TYPE_NONE, null);
                        }
                    });
                    set.start();
                }
            });

            final boolean[] pendingBackClose = new boolean[]{false};

            dialog.setOnKeyListener((d, keyCode, event) -> {
                if (keyCode == KeyEvent.KEYCODE_BACK
                        || keyCode == KeyEvent.KEYCODE_BUTTON_B
                        || keyCode == KeyEvent.KEYCODE_ESCAPE) {
                    if (event.getAction() == KeyEvent.ACTION_DOWN) {
                        if (event.getRepeatCount() == 0) {
                            pendingBackClose[0] = true;
                        }
                        return true;
                    }
                    if (event.getAction() == KeyEvent.ACTION_UP) {
                        if (pendingBackClose[0]) {
                            pendingBackClose[0] = false;
                            resolveCurrentOption(backAction, -1, "");
                            dialog.dismiss();
                        }
                        return true;
                    }
                    return true;
                }

                if (event.getAction() != KeyEvent.ACTION_DOWN) {
                    return keyCode == KeyEvent.KEYCODE_BUTTON_A
                            || keyCode == KeyEvent.KEYCODE_BUTTON_B
                            || keyCode == KeyEvent.KEYCODE_DPAD_UP
                            || keyCode == KeyEvent.KEYCODE_DPAD_DOWN
                            || keyCode == KeyEvent.KEYCODE_DPAD_LEFT
                            || keyCode == KeyEvent.KEYCODE_DPAD_RIGHT;
                }

                // Show gamepad footer as soon as controller nav is used
                if (footerContainer.getVisibility() != View.VISIBLE
                        && (keyCode == KeyEvent.KEYCODE_DPAD_UP
                        || keyCode == KeyEvent.KEYCODE_DPAD_DOWN
                        || keyCode == KeyEvent.KEYCODE_DPAD_LEFT
                        || keyCode == KeyEvent.KEYCODE_DPAD_RIGHT
                        || keyCode == KeyEvent.KEYCODE_BUTTON_A)) {
                    footerContainer.setVisibility(View.VISIBLE);
                }

                View cur = dialog.getCurrentFocus();
                int rowIdx = -1;
                boolean onSecondary = false;
                for (int i = 0; i < navRows.size(); i++) {
                    NavRow r = navRows.get(i);
                    if (cur == r.primary) {
                        rowIdx = i;
                        onSecondary = false;
                        break;
                    }
                    if (r.secondary != null && cur == r.secondary) {
                        rowIdx = i;
                        onSecondary = true;
                        break;
                    }
                }

                if (rowIdx < 0) {
                    if (initialFocusTarget != null) {
                        initialFocusTarget.requestFocus();
                    }
                    return true;
                }

                NavRow currentRow = navRows.get(rowIdx);

                if (keyCode == KeyEvent.KEYCODE_DPAD_DOWN) {
                    int next = Math.min(navRows.size() - 1, rowIdx + 1);
                    navRows.get(next).primary.requestFocus();
                    return true;
                }

                if (keyCode == KeyEvent.KEYCODE_DPAD_UP) {
                    int prev = Math.max(0, rowIdx - 1);
                    navRows.get(prev).primary.requestFocus();
                    return true;
                }

                if (keyCode == KeyEvent.KEYCODE_DPAD_LEFT) {
                    if (currentRow.isSlider
                            && finalPerfOpacitySlider != null
                            && "perfOpacity".equals(currentRow.primary.getTag())) {
                        int nextProgress = Math.max(0, finalPerfOpacitySlider.getProgress() - 1);
                        finalPerfOpacitySlider.setProgress(nextProgress);
                        int step = nextProgress + 1;
                        if (finalPerfOpacityLabel != null) {
                            finalPerfOpacityLabel.setText((step * 10) + "%");
                        }
                        emitPerfOpacityChange(step / 10.0);
                        return true;
                    }
                    if (currentRow.isSlider && finalAudioGainSlider != null) {
                        int nextGain = Math.max(0, finalAudioGainSlider.getProgress() - 1);
                        finalAudioGainSlider.setProgress(nextGain);
                        if (finalAudioGainLabel != null) {
                            finalAudioGainLabel.setText(nextGain + "×");
                        }
                        emitAudioGainChange(nextGain);
                        return true;
                    }
                    if (currentRow.secondary != null && onSecondary) {
                        currentRow.primary.requestFocus();
                        return true;
                    }
                    return true;
                }

                if (keyCode == KeyEvent.KEYCODE_DPAD_RIGHT) {
                    if (currentRow.isSlider
                            && finalPerfOpacitySlider != null
                            && "perfOpacity".equals(currentRow.primary.getTag())) {
                        int nextProgress = Math.min(9, finalPerfOpacitySlider.getProgress() + 1);
                        finalPerfOpacitySlider.setProgress(nextProgress);
                        int step = nextProgress + 1;
                        if (finalPerfOpacityLabel != null) {
                            finalPerfOpacityLabel.setText((step * 10) + "%");
                        }
                        emitPerfOpacityChange(step / 10.0);
                        return true;
                    }
                    if (currentRow.isSlider && finalAudioGainSlider != null) {
                        int nextGain = Math.min(10, finalAudioGainSlider.getProgress() + 1);
                        finalAudioGainSlider.setProgress(nextGain);
                        if (finalAudioGainLabel != null) {
                            finalAudioGainLabel.setText(nextGain + "×");
                        }
                        emitAudioGainChange(nextGain);
                        return true;
                    }
                    if (currentRow.secondary != null && !onSecondary) {
                        currentRow.secondary.requestFocus();
                        return true;
                    }
                    return true;
                }

                if (keyCode == KeyEvent.KEYCODE_DPAD_CENTER
                        || keyCode == KeyEvent.KEYCODE_ENTER
                        || keyCode == KeyEvent.KEYCODE_NUMPAD_ENTER
                        || keyCode == KeyEvent.KEYCODE_BUTTON_A) {
                    if (currentRow.isSlider) {
                        return true;
                    }
                    if (cur != null && event.getRepeatCount() == 0) {
                        cur.performClick();
                        return true;
                    }
                    return true;
                }

                // Consume other gamepad buttons while menu is open so none leak to the game
                if (KeyEvent.isGamepadButton(keyCode)) {
                    return true;
                }

                return false;
            });

            dialog.show();
            if (window != null) {
                applyImmersiveFullscreen(window);
                window.clearFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
            }
        });
    }

    @ReactMethod
    public void showPickerPopup(ReadableMap options, Promise promise) {
        UiThreadUtil.runOnUiThread(() -> {
            Activity activity = getCurrentActivity();
            if (activity == null || activity.isFinishing()) {
                promise.reject("NO_ACTIVITY", "Current activity is not available");
                return;
            }

            dismissCurrent("cancel", "");
            currentPromise = promise;
            currentInput = null;

            ReadableArray items = options != null && options.hasKey("items") && !options.isNull("items")
                    ? options.getArray("items")
                    : null;
            if (items == null || items.size() == 0) {
                resolveCurrentOption("cancel", -1, "");
                return;
            }

            final int accentColor = parseColorSafe(getString(options, "accentColor", ""), DEFAULT_ACCENT);
            final int calmAccent = applyAlpha(accentColor, 0.72f);
            final Typeface fontRegular = Typeface.create("sans-serif", Typeface.NORMAL);
            final Typeface fontMedium = Typeface.create("sans-serif-medium", Typeface.NORMAL);

            String title = getString(options, "title", "");
            List<OptionItem> parsedItems = new ArrayList<>();
            for (int i = 0; i < items.size(); i++) {
                if (items.getType(i) != com.facebook.react.bridge.ReadableType.Map) {
                    continue;
                }
                ReadableMap item = items.getMap(i);
                String id = getString(item, "id", String.valueOf(i));
                String label = getString(item, "title", id);
                boolean active = getBoolean(item, "active", false);
                parsedItems.add(new OptionItem(i, id, label, "", 0, "tool", active));
            }
            if (parsedItems.isEmpty()) {
                resolveCurrentOption("cancel", -1, "");
                return;
            }

            Dialog dialog = new Dialog(activity) {
                @Override
                public boolean dispatchTouchEvent(MotionEvent ev) {
                    if (ev.getActionMasked() == MotionEvent.ACTION_DOWN) {
                        View cur = getCurrentFocus();
                        if (cur != null) {
                            cur.clearFocus();
                        }
                    }
                    return super.dispatchTouchEvent(ev);
                }
            };
            dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
            currentDialog = dialog;

            LinearLayout card = new LinearLayout(activity);
            card.setOrientation(LinearLayout.VERTICAL);
            card.setPadding(dp(activity, 16), dp(activity, 14), dp(activity, 16), dp(activity, 14));
            GradientDrawable cardBg = new GradientDrawable();
            cardBg.setColor(SURFACE_BG);
            cardBg.setCornerRadius(dp(activity, 12));
            cardBg.setStroke(dp(activity, 1), SURFACE_BORDER);
            card.setBackground(cardBg);

            LinearLayout header = new LinearLayout(activity);
            header.setOrientation(LinearLayout.HORIZONTAL);
            header.setGravity(Gravity.CENTER_VERTICAL);
            LinearLayout.LayoutParams headerParams = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
            );
            headerParams.bottomMargin = dp(activity, 10);

            TextView titleView = new TextView(activity);
            titleView.setText(title);
            titleView.setTextColor(TEXT_PRIMARY);
            titleView.setTextSize(15);
            titleView.setTypeface(fontMedium);
            titleView.setSingleLine(true);
            titleView.setEllipsize(TextUtils.TruncateAt.END);
            header.addView(titleView, new LinearLayout.LayoutParams(
                    0,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    1f
            ));

            TextView closeBtn = new TextView(activity);
            closeBtn.setText("✕");
            closeBtn.setTextColor(TEXT_SECONDARY);
            closeBtn.setTextSize(14);
            closeBtn.setGravity(Gravity.CENTER);
            closeBtn.setOnClickListener(v -> {
                resolveCurrentOption("cancel", -1, "");
                dialog.dismiss();
            });
            header.addView(closeBtn, new LinearLayout.LayoutParams(dp(activity, 32), dp(activity, 32)));
            card.addView(header, headerParams);

            List<View> rowViews = new ArrayList<>();
            View initialFocusView = null;
            for (int i = 0; i < parsedItems.size(); i++) {
                OptionItem item = parsedItems.get(i);
                View row = createSidebarRow(
                        activity,
                        item,
                        accentColor,
                        calmAccent,
                        fontRegular,
                        fontMedium,
                        dp(activity, 42),
                        dp(activity, 6),
                        14,
                        18,
                        false,
                        false,
                        false,
                        () -> {
                            resolveCurrentOption("select", item.originalIndex, item.id);
                            dialog.dismiss();
                        }
                );
                if (item.active) {
                    TextView check = new TextView(activity);
                    check.setText("✓");
                    check.setTextColor(accentColor);
                    check.setTextSize(15);
                    check.setTypeface(fontMedium);
                    ((LinearLayout) row).addView(check);
                }
                LinearLayout.LayoutParams rowParams = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                );
                if (i < parsedItems.size() - 1) {
                    rowParams.bottomMargin = dp(activity, 4);
                }
                card.addView(row, rowParams);
                rowViews.add(row);
                if (item.active && initialFocusView == null) {
                    initialFocusView = row;
                }
            }

            dialog.setContentView(card);
            dialog.setCancelable(true);
            dialog.setCanceledOnTouchOutside(true);
            dialog.setOnCancelListener(d -> resolveCurrentOption("cancel", -1, ""));
            dialog.setOnDismissListener(d -> {
                if (currentDialog == dialog) {
                    currentDialog = null;
                }
                resolveCurrentOption("cancel", -1, "");
            });

            Window window = dialog.getWindow();
            if (window != null) {
                window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
                window.setDimAmount(0.45f);
                WindowManager.LayoutParams lp = window.getAttributes();
                lp.width = dp(activity, 296);
                lp.height = WindowManager.LayoutParams.WRAP_CONTENT;
                lp.gravity = Gravity.CENTER;
                window.setAttributes(lp);
                window.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
                window.addFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
            }

            final View focusTarget = initialFocusView != null ? initialFocusView : rowViews.get(0);
            dialog.setOnShowListener(d -> {
                if (focusTarget != null) {
                    focusTarget.requestFocus();
                }
            });

            final boolean[] pickerPendingBack = new boolean[]{false};
            dialog.setOnKeyListener((d, keyCode, event) -> {
                if (keyCode == KeyEvent.KEYCODE_BACK
                        || keyCode == KeyEvent.KEYCODE_BUTTON_B
                        || keyCode == KeyEvent.KEYCODE_ESCAPE) {
                    if (event.getAction() == KeyEvent.ACTION_DOWN) {
                        if (event.getRepeatCount() == 0) {
                            pickerPendingBack[0] = true;
                        }
                        return true;
                    }
                    if (event.getAction() == KeyEvent.ACTION_UP) {
                        if (pickerPendingBack[0]) {
                            pickerPendingBack[0] = false;
                            resolveCurrentOption("cancel", -1, "");
                            dialog.dismiss();
                        }
                        return true;
                    }
                    return true;
                }
                if (event.getAction() != KeyEvent.ACTION_DOWN) {
                    return KeyEvent.isGamepadButton(keyCode);
                }
                View cur = dialog.getCurrentFocus();
                int idx = rowViews.indexOf(cur);
                if (keyCode == KeyEvent.KEYCODE_DPAD_UP) {
                    int prev = idx > 0 ? idx - 1 : rowViews.size() - 1;
                    rowViews.get(prev).requestFocus();
                    return true;
                }
                if (keyCode == KeyEvent.KEYCODE_DPAD_DOWN) {
                    int next = (idx >= 0 && idx < rowViews.size() - 1) ? idx + 1 : 0;
                    rowViews.get(next).requestFocus();
                    return true;
                }
                if (keyCode == KeyEvent.KEYCODE_DPAD_CENTER
                        || keyCode == KeyEvent.KEYCODE_ENTER
                        || keyCode == KeyEvent.KEYCODE_NUMPAD_ENTER
                        || keyCode == KeyEvent.KEYCODE_BUTTON_A) {
                    if (cur != null && event.getRepeatCount() == 0) {
                        cur.performClick();
                        return true;
                    }
                    return true;
                }
                return KeyEvent.isGamepadButton(keyCode);
            });

            dialog.show();
            if (window != null) {
                applyImmersiveFullscreen(window);
                window.clearFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
            }
        });
    }

    private void applyImmersiveFullscreen(Window window) {
        if (window == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
            android.view.WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(
                        android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
            }
        } else {
            View decor = window.getDecorView();
            if (decor != null) {
                decor.setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                                | View.SYSTEM_UI_FLAG_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                );
            }
        }
    }

    private View createSidebarRow(
            Activity activity,
            OptionItem item,
            int accentColor,
            int calmAccent,
            Typeface fontRegular,
            Typeface fontMedium,
            int minHeightPx,
            int padVPx,
            int labelSp,
            int iconDp,
            boolean isToggle,
            boolean hasSubmenu,
            boolean isDanger,
            Runnable onClick
    ) {
        LinearLayout row = new LinearLayout(activity);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(activity, 8), padVPx, dp(activity, 8), padVPx);
        row.setMinimumHeight(minHeightPx);
        row.setFocusable(true);
        row.setFocusableInTouchMode(true);
        row.setClickable(true);
        row.setBackground(createRowBackground(activity, accentColor, isDanger));
        row.setOnClickListener(v -> onClick.run());
        attachReliableTouchHandler(row);

        if (item.iconRes != 0) {
            ImageView iconView = new ImageView(activity);
            iconView.setImageResource(item.iconRes);
            int iconColor = isDanger ? DANGER_TEXT : TEXT_SECONDARY;
            iconView.setColorFilter(iconColor);
            LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(
                    dp(activity, iconDp),
                    dp(activity, iconDp)
            );
            ip.rightMargin = dp(activity, 10);
            row.addView(iconView, ip);
        }

        TextView labelView = new TextView(activity);
        labelView.setText(item.label);
        labelView.setTextColor(isDanger ? DANGER_TEXT : TEXT_PRIMARY);
        labelView.setTextSize(labelSp);
        labelView.setTypeface("pressNexus".equals(item.id) ? fontMedium : fontRegular);
        labelView.setMaxLines(1);
        labelView.setSingleLine(true);
        labelView.setEllipsize(TextUtils.TruncateAt.END);
        row.addView(labelView, new LinearLayout.LayoutParams(
                0,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                1f
        ));

        if (isToggle) {
            View toggleView = createToggleSwitch(activity, item.active, calmAccent);
            toggleView.setTag("toggle_switch");
            LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(
                    dp(activity, 36),
                    dp(activity, 20)
            );
            tp.leftMargin = dp(activity, 8);
            row.addView(toggleView, tp);
        } else if (!TextUtils.isEmpty(item.valueText)) {
            TextView valueView = new TextView(activity);
            valueView.setText(item.valueText);
            valueView.setTextColor(TEXT_SECONDARY);
            valueView.setTextSize(13);
            valueView.setTypeface(fontRegular);
            valueView.setSingleLine(true);
            applyTabularNums(valueView);
            LinearLayout.LayoutParams vp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            );
            vp.leftMargin = dp(activity, 8);
            row.addView(valueView, vp);
        }

        if (hasSubmenu) {
            TextView chevron = new TextView(activity);
            chevron.setText("›");
            chevron.setTextColor(TEXT_MUTED);
            chevron.setTextSize(16);
            chevron.setTypeface(fontRegular);
            LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
            );
            cp.leftMargin = dp(activity, 6);
            row.addView(chevron, cp);
        }

        return row;
    }

    private View createShortcutButton(
            Activity activity,
            OptionItem item,
            int accentColor,
            Typeface fontRegular,
            int minHeightPx,
            int padVPx,
            boolean isRecordingActive,
            Runnable onClick
    ) {
        LinearLayout btn = new LinearLayout(activity);
        btn.setOrientation(LinearLayout.HORIZONTAL);
        btn.setGravity(Gravity.CENTER);
        btn.setPadding(dp(activity, 6), padVPx, dp(activity, 6), padVPx);
        btn.setMinimumHeight(minHeightPx);
        btn.setFocusable(true);
        btn.setFocusableInTouchMode(true);
        btn.setClickable(true);
        btn.setBackground(createRowBackground(activity, accentColor, isRecordingActive));
        btn.setOnClickListener(v -> onClick.run());
        attachReliableTouchHandler(btn);

        if (item.iconRes != 0) {
            ImageView iconView = new ImageView(activity);
            iconView.setImageResource(item.iconRes);
            iconView.setColorFilter(isRecordingActive ? BAD_COLOR : TEXT_SECONDARY);
            LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(
                    dp(activity, 15),
                    dp(activity, 15)
            );
            ip.rightMargin = dp(activity, 5);
            btn.addView(iconView, ip);
        }

        TextView labelView = new TextView(activity);
        labelView.setText(item.label);
        labelView.setTextColor(isRecordingActive ? BAD_COLOR : TEXT_PRIMARY);
        labelView.setTextSize(11.5f);
        labelView.setTypeface(fontRegular);
        labelView.setSingleLine(true);
        labelView.setEllipsize(TextUtils.TruncateAt.END);
        btn.addView(labelView, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        return btn;
    }

    private View createInlineChipButton(
            Activity activity,
            String text,
            int accentColor,
            Typeface fontMedium,
            int minHeightPx,
            Runnable onClick
    ) {
        TextView chip = new TextView(activity);
        chip.setText(text);
        chip.setTextColor(Color.parseColor("#D1D5DB"));
        chip.setTextSize(11.5f);
        chip.setTypeface(fontMedium);
        chip.setSingleLine(true);
        chip.setGravity(Gravity.CENTER);
        chip.setMinHeight(minHeightPx);
        chip.setMinWidth(dp(activity, 38));
        chip.setPadding(dp(activity, 6), 0, dp(activity, 6), 0);
        applyTabularNums(chip);
        chip.setFocusable(true);
        chip.setFocusableInTouchMode(true);
        chip.setClickable(true);
        chip.setBackground(createChipBackground(activity, accentColor));
        chip.setOnClickListener(v -> onClick.run());
        attachReliableTouchHandler(chip);
        return chip;
    }

    private StateListDrawable createChipBackground(Context context, int accentColor) {
        int radius = dp(context, 7);

        GradientDrawable focused = new GradientDrawable();
        focused.setCornerRadius(radius);
        focused.setColor(Color.argb(38, 255, 255, 255));
        focused.setStroke(dp(context, 2), accentColor);

        GradientDrawable pressed = new GradientDrawable();
        pressed.setCornerRadius(radius);
        pressed.setColor(Color.argb(46, 255, 255, 255));

        GradientDrawable normal = new GradientDrawable();
        normal.setCornerRadius(radius);
        normal.setColor(Color.argb(20, 255, 255, 255));

        StateListDrawable states = new StateListDrawable();
        states.addState(new int[]{android.R.attr.state_focused}, focused);
        states.addState(new int[]{android.R.attr.state_pressed}, pressed);
        states.addState(new int[]{}, normal);
        return states;
    }

    private View createToggleSwitch(Context context, boolean checked, int activeTrackColor) {
        FrameLayout track = new FrameLayout(context);
        GradientDrawable trackBg = new GradientDrawable();
        trackBg.setCornerRadius(dp(context, 10));
        trackBg.setColor(checked ? activeTrackColor : Color.argb(46, 255, 255, 255));
        track.setBackground(trackBg);

        View thumb = new View(context);
        GradientDrawable thumbBg = new GradientDrawable();
        thumbBg.setShape(GradientDrawable.OVAL);
        thumbBg.setColor(checked ? TEXT_PRIMARY : Color.parseColor("#CBD5E1"));
        thumb.setBackground(thumbBg);

        int thumbSize = dp(context, 14);
        FrameLayout.LayoutParams tp = new FrameLayout.LayoutParams(
                thumbSize,
                thumbSize,
                Gravity.CENTER_VERTICAL | (checked ? Gravity.END : Gravity.START)
        );
        int inset = dp(context, 3);
        tp.leftMargin = inset;
        tp.rightMargin = inset;
        track.addView(thumb, tp);
        return track;
    }

    private void updateToggleSwitch(View toggleView, boolean checked, int activeTrackColor) {
        if (!(toggleView instanceof FrameLayout)) {
            return;
        }
        FrameLayout track = (FrameLayout) toggleView;
        if (track.getBackground() instanceof GradientDrawable) {
            ((GradientDrawable) track.getBackground())
                    .setColor(checked ? activeTrackColor : Color.argb(46, 255, 255, 255));
        }
        if (track.getChildCount() > 0) {
            View thumb = track.getChildAt(0);
            if (thumb.getBackground() instanceof GradientDrawable) {
                ((GradientDrawable) thumb.getBackground())
                        .setColor(checked ? TEXT_PRIMARY : Color.parseColor("#CBD5E1"));
            }
            if (thumb.getLayoutParams() instanceof FrameLayout.LayoutParams) {
                FrameLayout.LayoutParams tp = (FrameLayout.LayoutParams) thumb.getLayoutParams();
                tp.gravity = Gravity.CENTER_VERTICAL | (checked ? Gravity.END : Gravity.START);
                thumb.setLayoutParams(tp);
            }
        }
    }

    private TextView createKeycap(Context context, String text, Typeface fontMedium) {
        TextView badge = new TextView(context);
        badge.setText(text);
        badge.setTextColor(Color.parseColor("#0E1117"));
        badge.setTextSize(10);
        badge.setTypeface(fontMedium);
        badge.setGravity(Gravity.CENTER);
        badge.setMinWidth(dp(context, 18));
        badge.setPadding(dp(context, 5), 0, dp(context, 5), 0);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#E5E7EB"));
        bg.setCornerRadius(dp(context, text.length() > 1 ? 5 : 9));
        badge.setBackground(bg);
        return badge;
    }

    private void addSectionSpacer(Context context, LinearLayout parent, int heightDp) {
        View spacer = new View(context);
        parent.addView(spacer, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(context, heightDp)
        ));
    }

    private void addSectionDivider(Context context, LinearLayout parent, int marginDp) {
        View div = new View(context);
        div.setBackgroundColor(DIVIDER_COLOR);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(context, 1)
        );
        lp.topMargin = dp(context, marginDp);
        lp.bottomMargin = dp(context, marginDp);
        parent.addView(div, lp);
    }

    private void attachReliableTouchHandler(View view) {
        view.setOnTouchListener((v, event) -> {
            switch (event.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    v.setPressed(true);
                    return true;
                case MotionEvent.ACTION_UP:
                    boolean wasPressed = v.isPressed();
                    v.setPressed(false);
                    if (wasPressed) {
                        v.performClick();
                    }
                    return true;
                case MotionEvent.ACTION_MOVE:
                    v.setPressed(event.getX() >= 0
                            && event.getX() < v.getWidth()
                            && event.getY() >= 0
                            && event.getY() < v.getHeight());
                    return true;
                case MotionEvent.ACTION_CANCEL:
                    v.setPressed(false);
                    return true;
                default:
                    return true;
            }
        });
    }

    private StateListDrawable createRowBackground(Context context, int accentColor, boolean isDanger) {
        StateListDrawable states = new StateListDrawable();
        int radius = dp(context, 8);
        int focusStroke = isDanger ? DANGER_FOCUS_STROKE : accentColor;

        GradientDrawable pressed = new GradientDrawable();
        pressed.setColor(Color.argb(34, 255, 255, 255));
        pressed.setCornerRadius(radius);
        pressed.setStroke(dp(context, 2), focusStroke);

        GradientDrawable focused = new GradientDrawable();
        focused.setColor(Color.argb(20, 255, 255, 255));
        focused.setCornerRadius(radius);
        focused.setStroke(dp(context, 2), focusStroke);

        GradientDrawable normal = new GradientDrawable();
        normal.setColor(Color.TRANSPARENT);
        normal.setCornerRadius(radius);

        states.addState(new int[]{android.R.attr.state_pressed}, pressed);
        states.addState(new int[]{android.R.attr.state_focused}, focused);
        states.addState(new int[]{}, normal);
        return states;
    }

    private void applyTabularNums(TextView view) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            view.setFontFeatureSettings("tnum");
        }
    }

    private String stripEmojiPrefix(String text) {
        if (text == null) {
            return "";
        }
        return text.replace("⏱️", "").replace("⏱", "").trim();
    }

    private String formatRemainingString(int remainingMinutes, String minLeftLabel, String hoursMinLeftLabel) {
        if (remainingMinutes >= 60) {
            int hours = remainingMinutes / 60;
            int mins = remainingMinutes % 60;
            try {
                if (hoursMinLeftLabel.indexOf("%d") != -1
                        && hoursMinLeftLabel.indexOf("%d") != hoursMinLeftLabel.lastIndexOf("%d")) {
                    return String.format(Locale.US, hoursMinLeftLabel, hours, mins);
                }
            } catch (Exception ignored) {}
            return hours + "h " + mins + "m";
        }
        try {
            if (minLeftLabel.contains("%d")) {
                return String.format(Locale.US, minLeftLabel, Math.max(1, remainingMinutes));
            }
        } catch (Exception ignored) {}
        return Math.max(1, remainingMinutes) + "m";
    }

    private int parseColorSafe(String hex, int fallback) {
        if (TextUtils.isEmpty(hex)) {
            return fallback;
        }
        try {
            return Color.parseColor(hex.trim());
        } catch (Exception ignored) {
            return fallback;
        }
    }

    private int applyAlpha(int color, float alpha) {
        int a = Math.max(0, Math.min(255, Math.round(255 * alpha)));
        return Color.argb(a, Color.red(color), Color.green(color), Color.blue(color));
    }

    private long parseElapsedSeconds(String text) {
        if (TextUtils.isEmpty(text)) {
            return -1;
        }
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(\\d+):(\\d{2})(?::(\\d{2}))?").matcher(text);
        if (m.find()) {
            try {
                if (m.group(3) != null) {
                    long h = Long.parseLong(m.group(1));
                    long min = Long.parseLong(m.group(2));
                    long s = Long.parseLong(m.group(3));
                    return h * 3600 + min * 60 + s;
                } else {
                    long min = Long.parseLong(m.group(1));
                    long s = Long.parseLong(m.group(2));
                    return min * 60 + s;
                }
            } catch (Exception ignored) {}
        }
        return -1;
    }

    private String formatDuration(long totalSeconds) {
        long s = Math.max(0, totalSeconds);
        long hours = s / 3600;
        long minutes = (s % 3600) / 60;
        long seconds = s % 60;
        if (hours > 0) {
            return String.format(Locale.US, "%d:%02d:%02d", hours, minutes, seconds);
        }
        return String.format(Locale.US, "%02d:%02d", minutes, seconds);
    }

    private String resolveOptionCategory(String id, String customCategory) {
        if (!TextUtils.isEmpty(customCategory)) {
            return customCategory;
        }
        if ("playtimeInfo".equals(id)) {
            return "status";
        }
        if ("togglePerformance".equals(id)
                || "toggleStreamInputFps".equals(id)
                || "toggleVirtualGamepad".equals(id)
                || "toggleRecording".equals(id)
                || "takeScreenshot".equals(id)
                || "editVirtualGamepad".equals(id)
                || "toggleMicrophone".equals(id)) {
            return "tool";
        }
        if ("pressNexus".equals(id)
                || "longPressNexus".equals(id)
                || "sendText".equals(id)) {
            return "controller";
        }
        if ("saveSessionAndDisconnect".equals(id)
                || "disconnectPowerOff".equals(id)) {
            return "session";
        }
        if ("disconnect".equals(id)) {
            return "danger";
        }
        return "general";
    }

    private int resolveOptionIconRes(String id, String label, String customIcon, boolean active) {
        if ("fg".equals(customIcon)) {
            return R.drawable.ic_bs_fg;
        }
        if (id == null) {
            return R.drawable.ic_bs_sliders;
        }
        if (id.startsWith("perfMetric_")) {
            return 0;
        }
        switch (id) {
            case "togglePerformance":
                return R.drawable.ic_bs_activity;
            case "imageEnhancement":
                return R.drawable.ic_bs_enhance;
            case "performanceOptions":
                return R.drawable.ic_bs_sliders;
            case "framegenOptions":
            case "toggleStreamInputFps":
                return R.drawable.ic_bs_fg;
            case "toggleVirtualGamepad":
                return R.drawable.ic_bs_controller;
            case "toggleRecording":
                return (active || (label != null && label.toLowerCase(Locale.US).contains("stop")))
                        ? R.drawable.ic_bs_stop
                        : R.drawable.ic_bs_record;
            case "takeScreenshot":
                return R.drawable.ic_bs_camera;
            case "editVirtualGamepad":
                return R.drawable.ic_bs_sliders;
            case "toggleMicrophone":
                return (active || (label != null && (label.contains("Close") || label.contains("Mute"))))
                        ? R.drawable.ic_bs_mic_mute
                        : R.drawable.ic_bs_mic;
            case "pressNexus":
            case "longPressNexus":
                return R.drawable.ic_bs_xbox;
            case "sendText":
                return R.drawable.ic_bs_chat;
            case "saveSessionAndDisconnect":
                return R.drawable.ic_bs_floppy;
            case "disconnectPowerOff":
            case "disconnect":
                return R.drawable.ic_bs_power;
            default:
                return R.drawable.ic_bs_sliders;
        }
    }

    private int resolveInputType(int inputScope) {
        switch (inputScope) {
            case 1:
                return InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI;
            case 5:
                return InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS;
            case 29:
                return InputType.TYPE_CLASS_NUMBER;
            case 31:
                return InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD;
            case 32:
                return InputType.TYPE_CLASS_PHONE;
            default:
                return InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE;
        }
    }

    private void emitAudioGainChange(int gain) {
        WritableMap event = Arguments.createMap();
        event.putInt("value", Math.max(0, Math.min(10, gain)));
        getReactApplicationContext()
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
                .emit("NativeInputDialogAudioGainChange", event);
    }

    private void emitPerfMetricToggle(String id, boolean active) {
        WritableMap event = Arguments.createMap();
        event.putString("id", id == null ? "" : id);
        event.putBoolean("active", active);
        getReactApplicationContext()
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
                .emit("NativeInputDialogPerfMetricToggle", event);
    }

    private void emitPerfOpacityChange(double opacity) {
        WritableMap event = Arguments.createMap();
        double clamped = Math.max(0.1, Math.min(1.0, Math.round(opacity * 10.0) / 10.0));
        event.putDouble("value", clamped);
        getReactApplicationContext()
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
                .emit("NativeInputDialogPerfOpacityChange", event);
    }

    private void dismissCurrent(String action, String text) {
        resolveCurrent(action, text);
        if (currentDialog != null && currentDialog.isShowing()) {
            currentDialog.dismiss();
        }
        currentDialog = null;
        currentInput = null;
    }

    private void resolveCurrent(String action, String text) {
        if (currentPromise == null) {
            return;
        }
        Promise promise = currentPromise;
        currentPromise = null;
        WritableMap result = Arguments.createMap();
        result.putString("action", action);
        result.putString("text", text == null ? "" : text);
        promise.resolve(result);
    }

    private void resolveCurrentOption(String action, int index, String id) {
        if (currentPromise == null) {
            return;
        }
        Promise promise = currentPromise;
        currentPromise = null;
        WritableMap result = Arguments.createMap();
        result.putString("action", action);
        result.putInt("index", index);
        result.putString("id", id == null ? "" : id);
        promise.resolve(result);
    }

    private String getCurrentText() {
        if (currentInput == null) {
            return "";
        }
        return currentInput.getText().toString();
    }

    private String getString(ReadableMap map, String key, String fallback) {
        if (map != null && map.hasKey(key) && !map.isNull(key)) {
            return map.getString(key);
        }
        return fallback;
    }

    private int getInt(ReadableMap map, String key, int fallback) {
        if (map != null && map.hasKey(key) && !map.isNull(key)) {
            return map.getInt(key);
        }
        return fallback;
    }

    private boolean getBoolean(ReadableMap map, String key, boolean fallback) {
        if (map != null && map.hasKey(key) && !map.isNull(key)) {
            return map.getBoolean(key);
        }
        return fallback;
    }

    private int dp(Context context, float value) {
        return Math.round(value * context.getResources().getDisplayMetrics().density);
    }
}
