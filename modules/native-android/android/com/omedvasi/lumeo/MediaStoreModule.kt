package com.omedvasi.lumeo

import android.content.ContentValues
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.util.concurrent.Executors

class MediaStoreModule(
    private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

    private val executor = Executors.newSingleThreadExecutor()

    override fun getName(): String = "MediaStoreModule"

    @ReactMethod
    fun saveVideoToGallery(
        sourceUriOrPath: String,
        displayFileName: String,
        albumName: String,
        promise: Promise,
    ) {
        executor.execute {
            try {
                val safeAlbum = albumName.trim().ifEmpty { "Lumeo" }.replace(Regex("[\\\\/:*?\"<>|]"), "_")
                val rawName = displayFileName.trim().ifEmpty { "Lumeo_Video.mp4" }
                    .replace(Regex("[\\\\/:*?\"<>|]"), "_")
                val lower = rawName.lowercase()
                val mimeType = when {
                    lower.endsWith(".mkv") -> "video/x-matroska"
                    lower.endsWith(".webm") -> "video/webm"
                    else -> "video/mp4"
                }
                val finalName = if (lower.endsWith(".mp4") || lower.endsWith(".mkv") || lower.endsWith(".webm")) {
                    rawName
                } else {
                    "$rawName.mp4"
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val resolver = reactContext.contentResolver
                    val collection = MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                    val values = ContentValues().apply {
                        put(MediaStore.Video.Media.DISPLAY_NAME, finalName)
                        put(MediaStore.Video.Media.MIME_TYPE, mimeType)
                        put(MediaStore.Video.Media.RELATIVE_PATH, "${Environment.DIRECTORY_MOVIES}/$safeAlbum")
                        put(MediaStore.Video.Media.IS_PENDING, 1)
                    }

                    val itemUri = resolver.insert(collection, values)
                        ?: throw IOException("Unable to create MediaStore entry for $finalName")

                    try {
                        openSourceStream(sourceUriOrPath).use { input ->
                            val out = resolver.openOutputStream(itemUri, "w")
                                ?: throw IOException("Unable to open MediaStore output stream")
                            out.use { output ->
                                val buf = ByteArray(64 * 1024)
                                var read = input.read(buf)
                                while (read != -1) {
                                    output.write(buf, 0, read)
                                    read = input.read(buf)
                                }
                                output.flush()
                            }
                        }

                        val readyValues = ContentValues().apply {
                            put(MediaStore.Video.Media.IS_PENDING, 0)
                        }
                        resolver.update(itemUri, readyValues, null, null)

                        val map = Arguments.createMap().apply {
                            putString("uri", itemUri.toString())
                            putString("fileName", finalName)
                            putString("folder", "${Environment.DIRECTORY_MOVIES}/$safeAlbum")
                        }
                        promise.resolve(map)
                    } catch (err: Exception) {
                        runCatching { resolver.delete(itemUri, null, null) }
                        throw err
                    }
                } else {
                    @Suppress("DEPRECATION")
                    val moviesDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES)
                    val targetDir = File(moviesDir, safeAlbum)
                    if (!targetDir.exists()) targetDir.mkdirs()

                    var outFile = File(targetDir, finalName)
                    if (outFile.exists()) {
                        val dot = finalName.lastIndexOf('.')
                        val base = if (dot > 0) finalName.substring(0, dot) else finalName
                        val ext = if (dot > 0) finalName.substring(dot) else ".mp4"
                        var counter = 1
                        while (outFile.exists() && counter < 100) {
                            outFile = File(targetDir, "${base}_($counter)$ext")
                            counter++
                        }
                    }

                    openSourceStream(sourceUriOrPath).use { input ->
                        FileOutputStream(outFile).use { output ->
                            val buf = ByteArray(64 * 1024)
                            var read = input.read(buf)
                            while (read != -1) {
                                output.write(buf, 0, read)
                                read = input.read(buf)
                            }
                            output.flush()
                        }
                    }

                    MediaScannerConnection.scanFile(
                        reactContext,
                        arrayOf(outFile.absolutePath),
                        arrayOf(mimeType),
                        null,
                    )

                    val map = Arguments.createMap().apply {
                        putString("uri", Uri.fromFile(outFile).toString())
                        putString("fileName", outFile.name)
                        putString("folder", "${Environment.DIRECTORY_MOVIES}/$safeAlbum")
                    }
                    promise.resolve(map)
                }
            } catch (e: Exception) {
                promise.reject("GALLERY_SAVE_FAILED", e.message, e)
            }
        }
    }

    private fun openSourceStream(sourceUriOrPath: String): InputStream {
        return if (sourceUriOrPath.startsWith("content://")) {
            val uri = Uri.parse(sourceUriOrPath)
            reactContext.contentResolver.openInputStream(uri)
                ?: throw IOException("Unable to open content URI: $sourceUriOrPath")
        } else {
            val cleanPath = if (sourceUriOrPath.startsWith("file://")) {
                Uri.parse(sourceUriOrPath).path ?: sourceUriOrPath.removePrefix("file://")
            } else {
                sourceUriOrPath
            }
            val file = File(cleanPath)
            if (!file.exists()) {
                throw IOException("Source video missing: $cleanPath")
            }
            FileInputStream(file)
        }
    }
}

class GallerySavePackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(MediaStoreModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
