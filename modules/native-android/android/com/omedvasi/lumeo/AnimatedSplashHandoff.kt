package com.omedvasi.lumeo

import android.animation.ValueAnimator
import android.app.Activity
import android.app.Application
import android.app.Dialog
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.ContextThemeWrapper
import android.view.View
import android.view.ViewTreeObserver.OnPreDrawListener
import android.view.WindowManager
import android.view.animation.AccelerateInterpolator
import android.view.animation.DecelerateInterpolator
import android.widget.FrameLayout
import androidx.annotation.RequiresApi
import androidx.annotation.StyleRes
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import com.zoontek.rnbootsplash.R as BootSplashR
import kotlin.math.min
import kotlin.math.sin

internal object AnimatedSplashHandoff {
    private const val DRAW_DURATION_MS = 1280L
    private const val ENTER_ANIMATION_FALLBACK_MS = 160L
    private const val ANIMATION_END_BUFFER_MS = 120L
    private const val FADE_OUT_DURATION_MS = 260L
    private const val HARD_CAP_MS = 3400L

    private val mainHandler = Handler(Looper.getMainLooper())
    private val pendingPromises = mutableListOf<Promise>()

    private var active = false
    private var currentActivity: Activity? = null
    private var lifecycleCallbacks: Application.ActivityLifecycleCallbacks? = null
    private var dialog: AnimatedSplashDialog? = null
    private var container: FrameLayout? = null
    private var splashView: LumeoSplashCanvasView? = null

    private var dialogShown = false
    private var enterAnimationCompleted = false
    private var animationStarted = false
    private var animationFinished = false
    private var hideRequested = false
    private var hideFade = true
    private var hiding = false

    private val enterFallbackRunnable = Runnable {
        if (active && !animationStarted) {
            startAnimationIfReady()
        }
    }

    private val animationEndFallbackRunnable = Runnable {
        onAnimationFinished()
    }

    private val hardCapRunnable = Runnable {
        if (!active) return@Runnable
        animationFinished = true
        hideRequested = true
        maybeDismiss()
    }

    fun isInstalled(): Boolean = active || dialog != null

    fun install(activity: Activity, @StyleRes bootTheme: Int): Boolean {
        if (!ValueAnimator.areAnimatorsEnabled()) return false

        val backgroundColor = resolveBackgroundColor(activity, bootTheme)
        finishAndCleanup()

        applyPostBootSplashTheme(activity)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            setupSplashExit(activity)
        }

        active = true
        currentActivity = activity
        dialogShown = false
        enterAnimationCompleted = false
        animationStarted = false
        animationFinished = false
        hideRequested = false
        hideFade = true
        hiding = false

        holdFirstFrameUntilDialogShown(activity)
        registerDestroyCleanup(activity)

        val canvasView = LumeoSplashCanvasView(activity, backgroundColor) {
            mainHandler.post { onAnimationFinished() }
        }
        val splashContainer = FrameLayout(activity).apply {
            setBackgroundColor(backgroundColor)
            addView(
                canvasView,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT,
                ),
            )
        }
        val splashDialog = AnimatedSplashDialog(activity, bootTheme, splashContainer)
        splashView = canvasView
        container = splashContainer
        dialog = splashDialog

        mainHandler.post {
            if (!active || activity.isFinishing || activity.isDestroyed) {
                finishAndCleanup()
                return@post
            }
            splashDialog.showWithCallback {
                if (!active) return@showWithCallback
                dialogShown = true
                mainHandler.postDelayed(enterFallbackRunnable, ENTER_ANIMATION_FALLBACK_MS)
                mainHandler.postDelayed(hardCapRunnable, HARD_CAP_MS)
                if (enterAnimationCompleted) {
                    startAnimationIfReady()
                }
            }
        }

        return true
    }

    fun onEnterAnimationComplete(activity: Activity) {
        mainHandler.post {
            if (!active || activity !== currentActivity) return@post
            enterAnimationCompleted = true
            startAnimationIfReady()
        }
    }

    fun requestHide(fade: Boolean, promise: Promise? = null) {
        mainHandler.post {
            if (!active) {
                promise?.resolve(true)
                return@post
            }
            if (promise != null) {
                pendingPromises.add(promise)
            }
            if (!hideRequested) {
                hideFade = fade
            } else if (!fade) {
                hideFade = false
            }
            hideRequested = true
            maybeDismiss()
        }
    }

    @RequiresApi(Build.VERSION_CODES.S)
    private fun setupSplashExit(activity: Activity) {
        val splash = activity.splashScreen
        splash.setOnExitAnimationListener { view ->
            view.remove()
            splash.clearOnExitAnimationListener()
        }
    }

    private fun applyPostBootSplashTheme(activity: Activity) {
        val typedValue = TypedValue()
        if (activity.theme.resolveAttribute(BootSplashR.attr.postBootSplashTheme, typedValue, true)) {
            if (typedValue.resourceId != 0) {
                activity.setTheme(typedValue.resourceId)
            }
        }
    }

    private fun resolveBackgroundColor(activity: Activity, @StyleRes bootTheme: Int): Int {
        val themed = ContextThemeWrapper(activity, bootTheme)
        val typedValue = TypedValue()
        if (themed.theme.resolveAttribute(BootSplashR.attr.bootSplashBackground, typedValue, true)) {
            if (typedValue.type in TypedValue.TYPE_FIRST_COLOR_INT..TypedValue.TYPE_LAST_COLOR_INT) {
                return typedValue.data
            }
            if (typedValue.resourceId != 0) {
                return ContextCompat.getColor(themed, typedValue.resourceId)
            }
        }
        return runCatching { ContextCompat.getColor(activity, R.color.bootsplash_background) }
            .getOrDefault(Color.parseColor("#0B0C10"))
    }

    private fun holdFirstFrameUntilDialogShown(activity: Activity) {
        val contentView = activity.findViewById<View>(android.R.id.content) ?: return
        contentView.viewTreeObserver.addOnPreDrawListener(object : OnPreDrawListener {
            override fun onPreDraw(): Boolean {
                if (active && !dialogShown) {
                    return false
                }
                contentView.viewTreeObserver.removeOnPreDrawListener(this)
                return true
            }
        })
    }

    private fun registerDestroyCleanup(activity: Activity) {
        val callbacks = object : Application.ActivityLifecycleCallbacks {
            override fun onActivityDestroyed(destroyed: Activity) {
                if (destroyed === currentActivity) {
                    finishAndCleanup()
                }
            }
            override fun onActivityCreated(a: Activity, s: Bundle?) = Unit
            override fun onActivityStarted(a: Activity) = Unit
            override fun onActivityResumed(a: Activity) = Unit
            override fun onActivityPaused(a: Activity) = Unit
            override fun onActivityStopped(a: Activity) = Unit
            override fun onActivitySaveInstanceState(a: Activity, outState: Bundle) = Unit
        }
        lifecycleCallbacks = callbacks
        activity.application.registerActivityLifecycleCallbacks(callbacks)
    }

    private fun startAnimationIfReady() {
        if (!active || !dialogShown || animationStarted) return
        val view = splashView ?: run {
            onAnimationFinished()
            return
        }
        animationStarted = true
        mainHandler.removeCallbacks(enterFallbackRunnable)
        mainHandler.postDelayed(animationEndFallbackRunnable, DRAW_DURATION_MS + ANIMATION_END_BUFFER_MS)
        view.startAnimation(DRAW_DURATION_MS)
    }

    private fun onAnimationFinished() {
        if (!active || animationFinished) return
        animationFinished = true
        mainHandler.removeCallbacks(animationEndFallbackRunnable)
        maybeDismiss()
    }

    private fun maybeDismiss() {
        if (!active || hiding || !animationFinished || !hideRequested) return
        hiding = true
        mainHandler.removeCallbacks(hardCapRunnable)

        val splashContainer = container
        if (hideFade && splashContainer != null) {
            splashContainer
                .animate()
                .alpha(0f)
                .scaleX(1.045f)
                .scaleY(1.045f)
                .setDuration(FADE_OUT_DURATION_MS)
                .setInterpolator(AccelerateInterpolator(1.2f))
                .withLayer()
                .withEndAction { finishAndCleanup() }
                .start()
        } else {
            finishAndCleanup()
        }
    }

    private fun finishAndCleanup() {
        mainHandler.removeCallbacks(enterFallbackRunnable)
        mainHandler.removeCallbacks(animationEndFallbackRunnable)
        mainHandler.removeCallbacks(hardCapRunnable)

        splashView?.stopAnimation()
        splashView = null

        container?.animate()?.cancel()
        container = null

        dialog?.let { splashDialog ->
            if (splashDialog.isShowing) {
                runCatching { splashDialog.dismiss() }
            }
        }
        dialog = null

        val activity = currentActivity
        val callbacks = lifecycleCallbacks
        if (activity != null && callbacks != null) {
            activity.application.unregisterActivityLifecycleCallbacks(callbacks)
        }
        lifecycleCallbacks = null
        currentActivity = null

        active = false
        hiding = false
        dialogShown = false
        enterAnimationCompleted = false
        animationStarted = false
        animationFinished = false
        hideRequested = false
        hideFade = true

        if (pendingPromises.isNotEmpty()) {
            val toResolve = pendingPromises.toList()
            pendingPromises.clear()
            for (promise in toResolve) {
                promise.resolve(true)
            }
        }
    }
}

private class LumeoSplashCanvasView(
    context: Context,
    private val bgColor: Int,
    private val onComplete: () -> Unit,
) : View(context) {

    private var progress = 0f
    private var animator: ValueAnimator? = null
    private val density = context.resources.displayMetrics.density
    private val starPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 2f * density
    }
    private val sparklePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#FDE68A")
    }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
        letterSpacing = -0.02f
    }
    private val pathMatrix = Matrix()
    private val starPath = buildUnitStarPath()
    private val miniStarPath = buildUnitStarPath()
    private val drawStarPath = Path()
    private val drawMiniPath = Path()

    init {
        setLayerType(LAYER_TYPE_HARDWARE, null)
    }

    fun startAnimation(durationMs: Long) {
        animator?.cancel()
        animator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = durationMs
            interpolator = DecelerateInterpolator(1.1f)
            addUpdateListener { anim ->
                progress = anim.animatedValue as Float
                invalidate()
                if (progress >= 1f) {
                    onComplete()
                }
            }
            start()
        }
    }

    fun stopAnimation() {
        animator?.cancel()
        animator = null
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        canvas.drawColor(bgColor)

        val cx = w * 0.5f
        val cy = h * 0.5f - (14f * density * easeOutCubic(progress))
        val baseStarSize = 84f * density

        val glowAlpha = (0.28f + 0.65f * easeOutCubic(min(1f, progress / 0.5f))).coerceIn(0f, 1f)
        val glowRadius = (130f + 58f * sin(progress * Math.PI).toFloat()) * density
        glowPaint.shader = RadialGradient(
            cx,
            cy,
            glowRadius,
            intArrayOf(
                Color.argb((glowAlpha * 95).toInt(), 245, 158, 11),
                Color.argb((glowAlpha * 32).toInt(), 251, 191, 36),
                Color.TRANSPARENT,
            ),
            floatArrayOf(0f, 0.45f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawCircle(cx, cy, glowRadius, glowPaint)

        val ringPhase = ((progress - 0.08f) / 0.72f).coerceIn(0f, 1f)
        if (ringPhase > 0f && ringPhase < 1f) {
            val ringRadius = baseStarSize * (0.55f + 1.85f * easeOutCubic(ringPhase))
            val ringAlpha = ((1f - ringPhase) * 0.68f * 255f).toInt().coerceIn(0, 255)
            ringPaint.color = Color.argb(ringAlpha, 251, 191, 36)
            canvas.drawCircle(cx, cy, ringRadius, ringPaint)
        }

        val pulse = 1f + 0.16f * sin(min(1f, progress * 1.45f) * Math.PI).toFloat()
        val rot = 14f * sin(min(1f, progress * 1.35f) * Math.PI).toFloat()
        val starRadius = (baseStarSize * 0.5f) * pulse

        pathMatrix.reset()
        pathMatrix.postScale(starRadius, starRadius)
        pathMatrix.postRotate(rot)
        pathMatrix.postTranslate(cx, cy)
        starPath.transform(pathMatrix, drawStarPath)

        starPaint.shader = LinearGradient(
            cx - starRadius,
            cy - starRadius,
            cx + starRadius,
            cy + starRadius,
            intArrayOf(
                Color.parseColor("#FEF3C7"),
                Color.parseColor("#FBBF24"),
                Color.parseColor("#D97706"),
            ),
            floatArrayOf(0f, 0.45f, 1f),
            Shader.TileMode.CLAMP,
        )
        canvas.drawPath(drawStarPath, starPaint)

        drawOrbitSparkle(canvas, cx - 56f * density, cy - 44f * density, 9f * density, 0.24f)
        drawOrbitSparkle(canvas, cx + 62f * density, cy - 30f * density, 7.5f * density, 0.34f)
        drawOrbitSparkle(canvas, cx + 48f * density, cy + 44f * density, 6.5f * density, 0.42f)

        val textPhase = ((progress - 0.16f) / 0.38f).coerceIn(0f, 1f)
        if (textPhase > 0f) {
            val eased = easeOutCubic(textPhase)
            val ty = cy + baseStarSize * 0.5f + 46f * density + (12f * density * (1f - eased))
            textPaint.textSize = 31f * density
            val alpha = (eased * 255f).toInt().coerceIn(0, 255)
            val sweep = ((progress - 0.35f) / 0.48f).coerceIn(0f, 1f)
            val shimmerCenter = cx - 90f * density + 180f * density * sweep
            textPaint.shader = LinearGradient(
                shimmerCenter - 45f * density,
                ty - 20f * density,
                shimmerCenter + 45f * density,
                ty + 10f * density,
                intArrayOf(
                    Color.argb(alpha, 244, 244, 248),
                    Color.argb(alpha, 253, 230, 138),
                    Color.argb(alpha, 244, 244, 248),
                ),
                floatArrayOf(0f, 0.5f, 1f),
                Shader.TileMode.CLAMP,
            )
            canvas.drawText("Lumeo", cx, ty, textPaint)
        }
    }

    private fun drawOrbitSparkle(
        canvas: Canvas,
        x: Float,
        y: Float,
        size: Float,
        delayProgress: Float,
    ) {
        val local = ((progress - delayProgress) / 0.30f).coerceIn(0f, 1f)
        if (local <= 0f) return
        val s = size * easeOutCubic(local)
        val alpha = (easeOutCubic(local) * 220f).toInt().coerceIn(0, 255)
        sparklePaint.alpha = alpha
        pathMatrix.reset()
        pathMatrix.postScale(s, s)
        pathMatrix.postTranslate(x, y)
        miniStarPath.transform(pathMatrix, drawMiniPath)
        canvas.drawPath(drawMiniPath, sparklePaint)
    }

    private fun easeOutCubic(t: Float): Float {
        val x = 1f - t.coerceIn(0f, 1f)
        return 1f - x * x * x
    }

    private fun buildUnitStarPath(): Path {
        return Path().apply {
            moveTo(0f, -1f)
            cubicTo(0.11f, -0.32f, 0.32f, -0.11f, 1f, 0f)
            cubicTo(0.32f, 0.11f, 0.11f, 0.32f, 0f, 1f)
            cubicTo(-0.11f, 0.32f, -0.32f, 0.11f, -1f, 0f)
            cubicTo(-0.32f, -0.11f, -0.11f, -0.32f, 0f, -1f)
            close()
        }
    }
}

private class AnimatedSplashDialog(
    activity: Activity,
    @StyleRes themeResId: Int,
    private val splashContent: View,
) : Dialog(activity, themeResId) {
    init {
        setOwnerActivity(activity)
        setCancelable(false)
        setCanceledOnTouchOutside(false)
    }

    @Deprecated("Deprecated in favor of OnBackPressedCallback")
    override fun onBackPressed() {
        ownerActivity?.moveTaskToBack(true)
    }

    fun showWithCallback(onShown: () -> Unit) {
        if (!isShowing) {
            setOnShowListener { onShown() }
            runCatching { super.show() }.onFailure { onShown() }
        } else {
            onShown()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        window?.apply {
            WindowCompat.setDecorFitsSystemWindows(this, false)
            setFormat(PixelFormat.TRANSLUCENT)
            setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
            setLayout(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                attributes = attributes.apply {
                    layoutInDisplayCutoutMode =
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                }
            }
            statusBarColor = Color.TRANSPARENT
            navigationBarColor = Color.TRANSPARENT
            setWindowAnimations(BootSplashR.style.BootSplashNoAnimation)
        }
        super.onCreate(savedInstanceState)
        setContentView(
            splashContent,
            WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
            ),
        )
    }
}

class AnimatedSplashModule(
    reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {
    override fun getName(): String = "AnimatedSplash"

    override fun getConstants(): Map<String, Any> =
        mapOf("installed" to AnimatedSplashHandoff.isInstalled())

    @ReactMethod
    fun hide(fade: Boolean, promise: Promise) {
        AnimatedSplashHandoff.requestHide(fade, promise)
    }
}

class AnimatedSplashPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(AnimatedSplashModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
