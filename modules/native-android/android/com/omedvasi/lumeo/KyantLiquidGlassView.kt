/*
 * Uses Apache-2.0 licensed AGSL shaders adapted from Kyant0/AndroidLiquidGlass
 * (https://github.com/Kyant0/AndroidLiquidGlass, Copyright 2025 Kyant).
 */
package com.omedvasi.lumeo

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.RenderEffect
import android.graphics.RenderNode
import android.graphics.RuntimeShader
import android.graphics.Shader
import android.os.Build
import android.os.SystemClock
import android.view.Choreographer
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.widget.FrameLayout
import androidx.annotation.RequiresApi
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManager
import com.facebook.react.uimanager.annotations.ReactProp
import kotlin.math.PI
import kotlin.math.max
import kotlin.math.min

private const val ROUNDED_RECT_SDF_AGSL = """
float radiusAt(float2 centeredCoord, float4 radii) {
    if (centeredCoord.x >= 0.0) {
        if (centeredCoord.y <= 0.0) return radii.y;
        else return radii.z;
    } else {
        if (centeredCoord.y <= 0.0) return radii.x;
        else return radii.w;
    }
}

float sdRoundedRect(float2 coord, float2 halfSize, float radius) {
    float2 cornerCoord = abs(coord) - (halfSize - float2(radius));
    float outside = length(max(cornerCoord, 0.0)) - radius;
    float inside = min(max(cornerCoord.x, cornerCoord.y), 0.0);
    return outside + inside;
}

float2 gradSdRoundedRect(float2 coord, float2 halfSize, float radius) {
    float2 cornerCoord = abs(coord) - (halfSize - float2(radius));
    if (cornerCoord.x >= 0.0 || cornerCoord.y >= 0.0) {
        return sign(coord) * normalize(max(cornerCoord, 0.0));
    } else {
        float gradX = step(cornerCoord.y, cornerCoord.x);
        return sign(coord) * float2(gradX, 1.0 - gradX);
    }
}"""

private const val KYANT_REFRACTION_AGSL = """
uniform shader content;

uniform float2 size;
uniform float2 offset;
uniform float4 cornerRadii;
uniform float refractionHeight;
uniform float refractionAmount;
uniform float depthEffect;

$ROUNDED_RECT_SDF_AGSL

float circleMap(float x) {
    return 1.0 - sqrt(1.0 - x * x);
}

half4 main(float2 coord) {
    float2 halfSize = size * 0.5;
    float2 centeredCoord = (coord + offset) - halfSize;
    float radius = radiusAt(centeredCoord, cornerRadii);

    float sd = sdRoundedRect(centeredCoord, halfSize, radius);
    if (-sd >= refractionHeight) {
        return content.eval(coord);
    }
    sd = min(sd, 0.0);

    float d = circleMap(1.0 - -sd / refractionHeight) * refractionAmount;
    float gradRadius = min(radius * 1.5, min(halfSize.x, halfSize.y));
    float2 grad = normalize(gradSdRoundedRect(centeredCoord, halfSize, gradRadius) + depthEffect * normalize(centeredCoord + float2(0.0001)));

    float2 refractedCoord = coord + d * grad;
    return content.eval(refractedCoord);
}"""

private const val KYANT_REFRACTION_DISPERSION_AGSL = """
uniform shader content;

uniform float2 size;
uniform float2 offset;
uniform float4 cornerRadii;
uniform float refractionHeight;
uniform float refractionAmount;
uniform float depthEffect;
uniform float chromaticAberration;

$ROUNDED_RECT_SDF_AGSL

float circleMap(float x) {
    return 1.0 - sqrt(1.0 - x * x);
}

half4 main(float2 coord) {
    float2 halfSize = size * 0.5;
    float2 centeredCoord = (coord + offset) - halfSize;
    float radius = radiusAt(centeredCoord, cornerRadii);

    float sd = sdRoundedRect(centeredCoord, halfSize, radius);
    if (-sd >= refractionHeight) {
        return content.eval(coord);
    }
    sd = min(sd, 0.0);

    float d = circleMap(1.0 - -sd / refractionHeight) * refractionAmount;
    float gradRadius = min(radius * 1.5, min(halfSize.x, halfSize.y));
    float2 grad = normalize(gradSdRoundedRect(centeredCoord, halfSize, gradRadius) + depthEffect * normalize(centeredCoord + float2(0.0001)));

    float2 refractedCoord = coord + d * grad;
    float dispersionIntensity = chromaticAberration * ((centeredCoord.x * centeredCoord.y) / max(halfSize.x * halfSize.y, 1.0));
    float2 dispersedCoord = d * grad * dispersionIntensity;

    half4 color = half4(0.0);

    half4 red = content.eval(refractedCoord + dispersedCoord);
    color.r += red.r / 3.5;
    color.a += red.a / 7.0;

    half4 orange = content.eval(refractedCoord + dispersedCoord * (2.0 / 3.0));
    color.r += orange.r / 3.5;
    color.g += orange.g / 7.0;
    color.a += orange.a / 7.0;

    half4 yellow = content.eval(refractedCoord + dispersedCoord * (1.0 / 3.0));
    color.r += yellow.r / 3.5;
    color.g += yellow.g / 3.5;
    color.a += yellow.a / 7.0;

    half4 green = content.eval(refractedCoord);
    color.g += green.g / 3.5;
    color.a += green.a / 7.0;

    half4 cyan = content.eval(refractedCoord - dispersedCoord * (1.0 / 3.0));
    color.g += cyan.g / 3.5;
    color.b += cyan.b / 3.0;
    color.a += cyan.a / 7.0;

    half4 blue = content.eval(refractedCoord - dispersedCoord * (2.0 / 3.0));
    color.b += blue.b / 3.0;
    color.a += blue.a / 7.0;

    half4 purple = content.eval(refractedCoord - dispersedCoord);
    color.r += purple.r / 7.0;
    color.b += purple.b / 3.0;
    color.a += purple.a / 7.0;

    return color;
}"""

private const val KYANT_HIGHLIGHT_AGSL = """
uniform float2 size;
uniform float4 cornerRadii;
layout(color) uniform half4 color;
uniform float angle;
uniform float falloff;

$ROUNDED_RECT_SDF_AGSL

half4 main(float2 coord) {
    float2 halfSize = size * 0.5;
    float2 centeredCoord = coord - halfSize;
    float radius = radiusAt(centeredCoord, cornerRadii);

    float gradRadius = min(radius * 1.5, min(halfSize.x, halfSize.y));
    float2 grad = gradSdRoundedRect(centeredCoord, halfSize, gradRadius);
    float2 normal = float2(cos(angle), sin(angle));
    float d = dot(grad, normal);
    float intensity = pow(abs(d), falloff);
    return color * intensity;
}"""

private interface GlassBackdropRenderer {
    fun drawBackdrop(
        canvas: Canvas,
        sourceView: View,
        hostLoc: IntArray,
        selfLoc: IntArray,
        width: Int,
        height: Int,
        cornerRadiusPx: Float,
        blurRadiusPx: Float,
        refractionHeightPx: Float,
        refractionAmountPx: Float,
        dispersion: Boolean,
        darkMode: Boolean,
        adaptiveTier: Int,
        activeScroll: Boolean,
        backdropDirty: Boolean,
        captureCanvasHolder: () -> Unit,
    )
    fun release()
}

@RequiresApi(Build.VERSION_CODES.TIRAMISU)
private class Api33LiquidGlassRenderer : GlassBackdropRenderer {
    private val captureNode = RenderNode("lumeo_kyant_capture")
    private val effectNode = RenderNode("lumeo_kyant_effect")
    private val refractionShader = RuntimeShader(KYANT_REFRACTION_AGSL)
    private val dispersionShader = RuntimeShader(KYANT_REFRACTION_DISPERSION_AGSL)
    private val highlightShader = RuntimeShader(KYANT_HIGHLIGHT_AGSL)
    private val rimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
    }
    private val vibrancyMatrix = ColorMatrix().apply { setSaturation(1.26f) }
    private val vibrancyFilter = ColorMatrixColorFilter(vibrancyMatrix)
    private val rimRect = RectF()
    private var effectDirty = true
    private var lastW = 0
    private var lastH = 0
    private var lastCaptureW = 0
    private var lastCaptureH = 0
    private var lastBlur = -1f
    private var lastTier = -1
    private var lastDispersion = false
    private var lastRefractionH = -1f
    private var lastRefractionAmt = -1f
    private var lastCorner = -1f
    private var lastDark = true

    override fun drawBackdrop(
        canvas: Canvas,
        sourceView: View,
        hostLoc: IntArray,
        selfLoc: IntArray,
        width: Int,
        height: Int,
        cornerRadiusPx: Float,
        blurRadiusPx: Float,
        refractionHeightPx: Float,
        refractionAmountPx: Float,
        dispersion: Boolean,
        darkMode: Boolean,
        adaptiveTier: Int,
        activeScroll: Boolean,
        backdropDirty: Boolean,
        captureCanvasHolder: () -> Unit,
    ) {
        if (!canvas.isHardwareAccelerated) return

        // Downsample backdrop to 0.25x during active scroll (94% fewer pixels than 1x)
        // and settle cleanly at 0.5x + crisp 1.0x highlight rim when idle.
        val captureScale = if (activeScroll || adaptiveTier >= 2) 0.25f else 0.5f
        val captureW = max(1, (width * captureScale).toInt())
        val captureH = max(1, (height * captureScale).toInt())
        val sizeChanged = width != lastW || height != lastH || captureW != lastCaptureW || captureH != lastCaptureH
        if (backdropDirty || sizeChanged || !captureNode.hasDisplayList()) {
            captureNode.setPosition(0, 0, captureW, captureH)
            val rec = captureNode.beginRecording(captureW, captureH)
            try {
                rec.clipRect(0f, 0f, captureW.toFloat(), captureH.toFloat())
                rec.scale(captureW.toFloat() / width.toFloat(), captureH.toFloat() / height.toFloat())
                rec.translate(
                    (hostLoc[0] - selfLoc[0]).toFloat(),
                    (hostLoc[1] - selfLoc[1]).toFloat(),
                )
                captureCanvasHolder()
                sourceView.draw(rec)
            } finally {
                captureNode.endRecording()
            }
        }

        val scaleX = captureW.toFloat() / width.toFloat()
        val scaleY = captureH.toFloat() / height.toFloat()
        val rawBlur = when (adaptiveTier) {
            0 -> if (activeScroll) min(blurRadiusPx, max(1.8f, blurRadiusPx * 0.72f)) else blurRadiusPx
            1 -> min(blurRadiusPx, max(1.5f, blurRadiusPx * 0.45f))
            else -> 0f
        }
        val effectiveBlur = rawBlur * scaleX
        // Keep 7-tap chromatic dispersion and AGSL lens refraction for settled / slow frames;
        // use hardware blur only during high-speed scroll so 60/120fps fling never stalls RenderThread.
        val useDispersion = dispersion && adaptiveTier == 0 && !activeScroll
        val useRefraction = !activeScroll && adaptiveTier <= 1

        val paramsChanged =
            sizeChanged ||
                effectiveBlur != lastBlur ||
                adaptiveTier != lastTier ||
                useDispersion != lastDispersion ||
                refractionHeightPx != lastRefractionH ||
                refractionAmountPx != lastRefractionAmt ||
                cornerRadiusPx != lastCorner ||
                darkMode != lastDark

        if (paramsChanged || effectDirty || !effectNode.hasDisplayList() || backdropDirty) {
            lastW = width
            lastH = height
            lastCaptureW = captureW
            lastCaptureH = captureH
            lastBlur = effectiveBlur
            lastTier = adaptiveTier
            lastDispersion = useDispersion
            lastRefractionH = refractionHeightPx
            lastRefractionAmt = refractionAmountPx
            lastCorner = cornerRadiusPx
            lastDark = darkMode
            effectDirty = false

            val cw = captureW.toFloat()
            val ch = captureH.toFloat()
            val clampedCorner = min(cornerRadiusPx * scaleY, ch * 0.5f)
            val safeRefHeight = min(refractionHeightPx * scaleY, ch * 0.48f)

            var chain: RenderEffect = RenderEffect.createColorFilterEffect(vibrancyFilter)
            if (effectiveBlur >= 0.8f) {
                val blurEffect = RenderEffect.createBlurEffect(
                    effectiveBlur,
                    effectiveBlur,
                    Shader.TileMode.CLAMP,
                )
                chain = RenderEffect.createChainEffect(blurEffect, chain)
            }

            if (useRefraction && safeRefHeight > 1f) {
                val activeShader = if (useDispersion) dispersionShader else refractionShader
                activeShader.setFloatUniform("size", cw, ch)
                activeShader.setFloatUniform("offset", 0f, 0f)
                activeShader.setFloatUniform(
                    "cornerRadii",
                    clampedCorner,
                    clampedCorner,
                    clampedCorner,
                    clampedCorner,
                )
                activeShader.setFloatUniform("refractionHeight", safeRefHeight)
                activeShader.setFloatUniform("refractionAmount", -refractionAmountPx * scaleY)
                activeShader.setFloatUniform("depthEffect", 0.24f)
                if (useDispersion) {
                    activeShader.setFloatUniform("chromaticAberration", 0.65f)
                }
                val lensEffect = RenderEffect.createRuntimeShaderEffect(activeShader, "content")
                chain = RenderEffect.createChainEffect(lensEffect, chain)
            }

            effectNode.setPosition(0, 0, captureW, captureH)
            effectNode.setRenderEffect(chain)
            val recEffect = effectNode.beginRecording(captureW, captureH)
            try {
                recEffect.drawRenderNode(captureNode)
            } finally {
                effectNode.endRecording()
            }
        }

        val effectSave = canvas.save()
        canvas.scale(1f / scaleX, 1f / scaleY)
        canvas.drawRenderNode(effectNode)
        canvas.restoreToCount(effectSave)

        // Kyant0 directional rim specular catchlight
        val w = width.toFloat()
        val h = height.toFloat()
        val r = min(cornerRadiusPx, h * 0.5f)
        val strokeW = max(1.5f, h * 0.025f)
        highlightShader.setFloatUniform("size", w, h)
        highlightShader.setFloatUniform("cornerRadii", r, r, r, r)
        highlightShader.setColorUniform(
            "color",
            if (darkMode) Color.argb(122, 255, 255, 255) else Color.argb(225, 255, 255, 255),
        )
        highlightShader.setFloatUniform("angle", (45.0 * PI / 180.0).toFloat())
        highlightShader.setFloatUniform("falloff", 1.1f)
        rimPaint.shader = highlightShader
        rimPaint.strokeWidth = strokeW
        rimRect.set(strokeW * 0.5f, strokeW * 0.5f, w - strokeW * 0.5f, h - strokeW * 0.5f)
        canvas.drawRoundRect(rimRect, max(0f, r - strokeW * 0.5f), max(0f, r - strokeW * 0.5f), rimPaint)
    }

    override fun release() {
        captureNode.discardDisplayList()
        effectNode.discardDisplayList()
        effectNode.setRenderEffect(null)
    }
}

@RequiresApi(Build.VERSION_CODES.S)
private class Api31BlurGlassRenderer : GlassBackdropRenderer {
    private val captureNode = RenderNode("lumeo_blur_capture")
    private var lastW = 0
    private var lastH = 0
    private var lastBlur = -1f
    private var lastTier = -1

    override fun drawBackdrop(
        canvas: Canvas,
        sourceView: View,
        hostLoc: IntArray,
        selfLoc: IntArray,
        width: Int,
        height: Int,
        cornerRadiusPx: Float,
        blurRadiusPx: Float,
        refractionHeightPx: Float,
        refractionAmountPx: Float,
        dispersion: Boolean,
        darkMode: Boolean,
        adaptiveTier: Int,
        activeScroll: Boolean,
        backdropDirty: Boolean,
        captureCanvasHolder: () -> Unit,
    ) {
        if (!canvas.isHardwareAccelerated) return
        val captureW = max(1, (width * 0.5f).toInt())
        val captureH = max(1, (height * 0.5f).toInt())
        val scaleX = captureW.toFloat() / width.toFloat()
        val scaleY = captureH.toFloat() / height.toFloat()
        val effectiveBlur = (when (adaptiveTier) {
            0 -> if (activeScroll) min(blurRadiusPx, max(1.8f, blurRadiusPx * 0.72f)) else blurRadiusPx
            1 -> min(blurRadiusPx, max(1.5f, blurRadiusPx * 0.45f))
            else -> 0f
        }) * scaleX
        if (backdropDirty || width != lastW || height != lastH || !captureNode.hasDisplayList()) {
            lastW = width
            lastH = height
            captureNode.setPosition(0, 0, captureW, captureH)
            val rec = captureNode.beginRecording(captureW, captureH)
            try {
                rec.clipRect(0f, 0f, captureW.toFloat(), captureH.toFloat())
                rec.scale(scaleX, scaleY)
                rec.translate(
                    (hostLoc[0] - selfLoc[0]).toFloat(),
                    (hostLoc[1] - selfLoc[1]).toFloat(),
                )
                captureCanvasHolder()
                sourceView.draw(rec)
            } finally {
                captureNode.endRecording()
            }
        }
        if (effectiveBlur != lastBlur || adaptiveTier != lastTier) {
            lastBlur = effectiveBlur
            lastTier = adaptiveTier
            captureNode.setRenderEffect(
                if (effectiveBlur >= 0.8f) {
                    RenderEffect.createBlurEffect(effectiveBlur, effectiveBlur, Shader.TileMode.CLAMP)
                } else {
                    null
                },
            )
        }
        val effectSave = canvas.save()
        canvas.scale(1f / scaleX, 1f / scaleY)
        canvas.drawRenderNode(captureNode)
        canvas.restoreToCount(effectSave)
    }

    override fun release() {
        captureNode.discardDisplayList()
        captureNode.setRenderEffect(null)
    }
}

class KyantLiquidGlassView(context: Context) : FrameLayout(context) {
    private val density = context.resources.displayMetrics.density
    private val clipPath = Path()
    private val clipRect = RectF()
    private val tintPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val edgeBorderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
    }

    private var cornerRadiusDp = 29f
    private var blurRadiusDp = 5f
    private var refractionHeightDp = 12f
    private var refractionAmountDp = 15f
    private var dispersionEnabled = true
    private var darkMode = true

    private var backdropDirty = true
    private var isCapturing = false
    private var lastDrawAtMs = 0L
    private var lastScrollAtMs = 0L
    private var invalidateQueued = false
    private var cachedSourceView: View? = null
    private var listenersAttached = false
    private val selfLoc = IntArray(2)
    private val hostLoc = IntArray(2)

    // Adaptive scroll governor backed by real Choreographer frame deltas + capture latency
    private var adaptiveTier = 0
    private var slowFrameStreak = 0
    private var fastFrameStreak = 0
    private var frameCounter = 0
    private var choreographerArmed = false
    private var lastChoreographerNs = 0L

    private val renderer: GlassBackdropRenderer? = when {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> Api33LiquidGlassRenderer()
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> Api31BlurGlassRenderer()
        else -> null
    }

    private val settleRunnable = Runnable {
        if (isAttachedToWindow && visibility == VISIBLE && !isCapturing) {
            backdropDirty = true
            invalidateQueued = true
            postInvalidateOnAnimation()
        }
    }

    private val choreographerCallback = object : Choreographer.FrameCallback {
        override fun doFrame(frameTimeNanos: Long) {
            choreographerArmed = false
            val prevNs = lastChoreographerNs
            lastChoreographerNs = frameTimeNanos
            if (prevNs > 0L) {
                val frameDeltaMs = (frameTimeNanos - prevNs) / 1_000_000f
                // Only inspect continuous scroll/anim frame cadence (skip idle gaps > 120ms)
                if (frameDeltaMs in 1f..120f) {
                    updateAdaptiveTierFromFrameDelta(frameDeltaMs)
                }
            }
            val nowMs = SystemClock.uptimeMillis()
            if (isAttachedToWindow && (nowMs - lastScrollAtMs) < 180L) {
                choreographerArmed = true
                Choreographer.getInstance().postFrameCallback(this)
            } else {
                lastChoreographerNs = 0L
            }
        }
    }

    private val scrollChangedListener = ViewTreeObserver.OnScrollChangedListener {
        val nowMs = SystemClock.uptimeMillis()
        lastScrollAtMs = nowMs
        if (!choreographerArmed && isAttachedToWindow) {
            choreographerArmed = true
            Choreographer.getInstance().postFrameCallback(choreographerCallback)
        }
        removeCallbacks(settleRunnable)
        postDelayed(settleRunnable, 160L)
        if (nowMs - lastDrawAtMs >= 96L) {
            markBackdropDirty()
        } else {
            backdropDirty = true
        }
    }

    private val globalLayoutListener = ViewTreeObserver.OnGlobalLayoutListener {
        markBackdropDirty()
    }

    init {
        setWillNotDraw(false)
    }

    fun setCornerRadiusDp(value: Float) {
        if (cornerRadiusDp != value) {
            cornerRadiusDp = value
            updateClipPath()
            invalidate()
        }
    }

    fun setBlurRadiusDp(value: Float) {
        if (blurRadiusDp != value) {
            blurRadiusDp = value
            backdropDirty = true
            invalidate()
        }
    }

    fun setRefractionHeightDp(value: Float) {
        if (refractionHeightDp != value) {
            refractionHeightDp = value
            backdropDirty = true
            invalidate()
        }
    }

    fun setRefractionAmountDp(value: Float) {
        if (refractionAmountDp != value) {
            refractionAmountDp = value
            backdropDirty = true
            invalidate()
        }
    }

    fun setDispersionEnabled(value: Boolean) {
        if (dispersionEnabled != value) {
            dispersionEnabled = value
            backdropDirty = true
            invalidate()
        }
    }

    fun setDarkMode(value: Boolean) {
        if (darkMode != value) {
            darkMode = value
            updateTintShader()
            invalidate()
        }
    }

    private fun markBackdropDirty() {
        backdropDirty = true
        if (isAttachedToWindow && visibility == VISIBLE && !isCapturing && !invalidateQueued) {
            invalidateQueued = true
            postInvalidateOnAnimation()
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        attachObservers()
        backdropDirty = true
        postInvalidateOnAnimation()
    }

    override fun onDetachedFromWindow() {
        removeCallbacks(settleRunnable)
        if (choreographerArmed) {
            Choreographer.getInstance().removeFrameCallback(choreographerCallback)
            choreographerArmed = false
        }
        lastChoreographerNs = 0L
        invalidateQueued = false
        detachObservers()
        cachedSourceView = null
        renderer?.release()
        super.onDetachedFromWindow()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        updateClipPath()
        updateTintShader()
        backdropDirty = true
    }

    private fun updateClipPath() {
        clipPath.reset()
        val w = width.toFloat()
        val h = height.toFloat()
        if (w > 0f && h > 0f) {
            val r = min(cornerRadiusDp * density, h * 0.5f)
            clipRect.set(0f, 0f, w, h)
            clipPath.addRoundRect(clipRect, r, r, Path.Direction.CW)
        }
    }

    private fun updateTintShader() {
        val h = max(1f, height.toFloat())
        tintPaint.shader = if (darkMode) {
            LinearGradient(
                0f,
                0f,
                0f,
                h,
                intArrayOf(
                    Color.argb(148, 22, 24, 32),
                    Color.argb(118, 16, 18, 25),
                    Color.argb(140, 20, 22, 30),
                ),
                floatArrayOf(0f, 0.55f, 1f),
                Shader.TileMode.CLAMP,
            )
        } else {
            LinearGradient(
                0f,
                0f,
                0f,
                h,
                intArrayOf(
                    Color.argb(182, 252, 253, 255),
                    Color.argb(142, 243, 246, 254),
                    Color.argb(166, 236, 241, 252),
                ),
                floatArrayOf(0f, 0.55f, 1f),
                Shader.TileMode.CLAMP,
            )
        }
    }

    private fun attachObservers() {
        if (listenersAttached) return
        val source = resolveSourceView() ?: return
        val vto = source.viewTreeObserver
        if (vto.isAlive) {
            vto.addOnScrollChangedListener(scrollChangedListener)
            listenersAttached = true
        }
    }

    private fun detachObservers() {
        if (!listenersAttached) return
        val vto = cachedSourceView?.viewTreeObserver ?: viewTreeObserver
        if (vto.isAlive) {
            vto.removeOnScrollChangedListener(scrollChangedListener)
        }
        listenersAttached = false
    }

    private fun isAncestorOrSelf(candidate: View, target: View): Boolean {
        var cur: View? = target
        while (cur != null) {
            if (cur === candidate) return true
            cur = cur.parent as? View
        }
        return false
    }

    private fun resolveSourceView(): View? {
        val existing = cachedSourceView
        if (existing != null && existing.isAttachedToWindow && !isAncestorOrSelf(existing, this)) {
            return existing
        }
        var cur: View? = this
        val selfHeight = max(height, (58f * density).toInt())
        while (cur != null) {
            val p = cur.parent as? ViewGroup ?: break
            if (p.childCount >= 2) {
                for (i in 0 until p.childCount) {
                    val sibling = p.getChildAt(i)
                    if (
                        sibling.visibility == VISIBLE &&
                        !isAncestorOrSelf(sibling, this) &&
                        sibling.width > 0 &&
                        sibling.height > selfHeight * 2
                    ) {
                        cachedSourceView = sibling
                        return sibling
                    }
                }
            }
            cur = p
        }
        return null
    }

    override fun dispatchDraw(canvas: Canvas) {
        if (isCapturing || width <= 0 || height <= 0) {
            super.dispatchDraw(canvas)
            return
        }
        invalidateQueued = false

        val saveCount = canvas.save()
        if (!clipPath.isEmpty) {
            canvas.clipPath(clipPath)
        }

        val source = resolveSourceView()
        if (source != null && !listenersAttached) {
            attachObservers()
        }

        val glassRenderer = renderer
        if (glassRenderer != null && source != null && canvas.isHardwareAccelerated) {
            val nowMs = SystemClock.uptimeMillis()
            val activeScroll = (nowMs - lastScrollAtMs) < 110L
            frameCounter++
            val minCaptureGapMs = when {
                adaptiveTier >= 2 -> 140L
                activeScroll -> 96L
                else -> 48L
            }
            val shouldRecapture =
                backdropDirty &&
                    (minCaptureGapMs == 0L || (nowMs - lastDrawAtMs) >= minCaptureGapMs)

            if (shouldRecapture) {
                lastDrawAtMs = nowMs
            }

            getLocationInWindow(selfLoc)
            source.getLocationInWindow(hostLoc)

            val tStartNs = System.nanoTime()
            isCapturing = true
            try {
                glassRenderer.drawBackdrop(
                    canvas = canvas,
                    sourceView = source,
                    hostLoc = hostLoc,
                    selfLoc = selfLoc,
                    width = width,
                    height = height,
                    cornerRadiusPx = cornerRadiusDp * density,
                    blurRadiusPx = blurRadiusDp * density,
                    refractionHeightPx = refractionHeightDp * density,
                    refractionAmountPx = refractionAmountDp * density,
                    dispersion = dispersionEnabled,
                    darkMode = darkMode,
                    adaptiveTier = adaptiveTier,
                    activeScroll = activeScroll,
                    backdropDirty = shouldRecapture,
                    captureCanvasHolder = {},
                )
            } finally {
                isCapturing = false
                if (shouldRecapture) {
                    backdropDirty = false
                }
            }
            val elapsedMs = (System.nanoTime() - tStartNs) / 1_000_000f
            if (shouldRecapture && elapsedMs > 12f) {
                updateAdaptiveTierFromFrameDelta(elapsedMs + 8f)
            }
        }

        // Translucent frosted tint preserves icon/label contrast over any poster brightness
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), tintPaint)

        // Subtle crisp glass hairline border when software/fallback path runs
        if (glassRenderer == null || adaptiveTier >= 2) {
            val r = min(cornerRadiusDp * density, height * 0.5f)
            edgeBorderPaint.strokeWidth = 1f * density
            edgeBorderPaint.color =
                if (darkMode) Color.argb(56, 255, 255, 255) else Color.argb(215, 255, 255, 255)
            clipRect.set(0.5f * density, 0.5f * density, width - 0.5f * density, height - 0.5f * density)
            canvas.drawRoundRect(clipRect, r, r, edgeBorderPaint)
        }

        canvas.restoreToCount(saveCount)
        super.dispatchDraw(canvas)
    }

    private fun updateAdaptiveTierFromFrameDelta(frameDeltaMs: Float) {
        if (frameDeltaMs > 20.5f) {
            fastFrameStreak = 0
            slowFrameStreak++
            if (slowFrameStreak >= 2 && adaptiveTier < 2) {
                adaptiveTier++
                slowFrameStreak = 0
            }
        } else if (frameDeltaMs < 18.2f) {
            slowFrameStreak = 0
            fastFrameStreak++
            if (fastFrameStreak >= 90 && adaptiveTier > 0) {
                adaptiveTier--
                fastFrameStreak = 0
            }
        } else {
            slowFrameStreak = 0
            fastFrameStreak = 0
        }
    }
}

class KyantLiquidGlassViewManager : SimpleViewManager<KyantLiquidGlassView>() {
    override fun getName(): String = "KyantLiquidGlassView"

    override fun createViewInstance(reactContext: ThemedReactContext): KyantLiquidGlassView =
        KyantLiquidGlassView(reactContext)

    @ReactProp(name = "cornerRadius", defaultFloat = 29f)
    fun setCornerRadius(view: KyantLiquidGlassView, value: Float) {
        view.setCornerRadiusDp(value)
    }

    @ReactProp(name = "blurRadius", defaultFloat = 5f)
    fun setBlurRadius(view: KyantLiquidGlassView, value: Float) {
        view.setBlurRadiusDp(value)
    }

    @ReactProp(name = "refractionHeight", defaultFloat = 12f)
    fun setRefractionHeight(view: KyantLiquidGlassView, value: Float) {
        view.setRefractionHeightDp(value)
    }

    @ReactProp(name = "refractionAmount", defaultFloat = 15f)
    fun setRefractionAmount(view: KyantLiquidGlassView, value: Float) {
        view.setRefractionAmountDp(value)
    }

    @ReactProp(name = "dispersion", defaultBoolean = true)
    fun setDispersion(view: KyantLiquidGlassView, value: Boolean) {
        view.setDispersionEnabled(value)
    }

    @ReactProp(name = "darkMode", defaultBoolean = true)
    fun setDarkMode(view: KyantLiquidGlassView, value: Boolean) {
        view.setDarkMode(value)
    }
}

class LiquidGlassPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        emptyList()

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        listOf(KyantLiquidGlassViewManager())
}
