package com.solarguard.alarm

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

object AppUpdater {
    private const val UPDATES_DIR_NAME = "updates"
    private const val TRUSTED_INITIAL_PREFIX =
        "https://github.com/Crazyfre/SolarOS_PowerCut_Notifier/releases/download/"
    private const val MAX_REDIRECTS = 5
    private const val MAX_APK_BYTES = 250L * 1024L * 1024L
    private const val CONNECT_TIMEOUT_MS = 15_000
    private const val READ_TIMEOUT_MS = 30_000
    private val VERSION_RE = Regex("^[0-9A-Za-z._+-]{1,40}$")
    private val SHA256_RE = Regex("^[0-9a-fA-F]{64}$")

    private val isDownloading = AtomicBoolean(false)
    private val progressPercent = AtomicInteger(0)

    fun getProgress(): Int = progressPercent.get()

    fun canInstallPackages(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    fun openInstallPermissionSettings(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
                    data = Uri.parse("package:${context.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)
                return
            } catch (_: Exception) {
                // Fall through to app details settings.
            }
        }
        try {
            val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(fallback)
        } catch (_: Exception) {
            // No activity available.
        }
    }

    fun clearCache(context: Context) {
        val dir = File(context.cacheDir, UPDATES_DIR_NAME)
        if (dir.exists()) {
            dir.listFiles()?.forEach { it.delete() }
        }
        progressPercent.set(0)
    }

    fun downloadApk(
        context: Context,
        rawUrl: String,
        rawVersion: String,
        expectedSha256: String
    ): String {
        val version = rawVersion.trim()
        require(VERSION_RE.matches(version) && !version.contains("..")) {
            "Invalid update version."
        }
        require(rawUrl.startsWith(TRUSTED_INITIAL_PREFIX)) {
            "Untrusted update download URL."
        }
        val sha = expectedSha256.trim().lowercase()
        require(sha.isEmpty() || SHA256_RE.matches(sha)) {
            "Invalid update checksum."
        }
        if (!isDownloading.compareAndSet(false, true)) {
            throw IllegalStateException("Update download already in progress.")
        }

        val dir = File(context.cacheDir, UPDATES_DIR_NAME).apply { mkdirs() }
        val targetFile = File(dir, "SolarGuard-$version.apk")
        val partFile = File(dir, "SolarGuard-$version.apk.part")

        try {
            // Reuse an already-downloaded verified APK for the same version.
            if (targetFile.isFile && verifyApk(context, targetFile, sha)) {
                progressPercent.set(100)
                return targetFile.absolutePath
            }

            // Drop stale APKs and partial files before starting a new download.
            dir.listFiles()?.forEach { file ->
                if (file.absolutePath != partFile.absolutePath) {
                    file.delete()
                }
            }
            partFile.delete()
            progressPercent.set(0)

            val connection = openTrustedConnection(rawUrl)
            try {
                val expectedLength = connection.contentLengthLong
                if (expectedLength > MAX_APK_BYTES) {
                    throw IllegalStateException("Update APK exceeds maximum allowed size.")
                }

                val digest = MessageDigest.getInstance("SHA-256")
                var totalRead = 0L
                val buffer = ByteArray(16 * 1024)

                connection.inputStream.use { input ->
                    FileOutputStream(partFile).use { output ->
                        while (true) {
                            val count = input.read(buffer)
                            if (count < 0) break
                            totalRead += count
                            if (totalRead > MAX_APK_BYTES) {
                                throw IllegalStateException("Update APK exceeds maximum allowed size.")
                            }
                            digest.update(buffer, 0, count)
                            output.write(buffer, 0, count)
                            if (expectedLength > 0) {
                                val pct = ((totalRead * 100L) / expectedLength).toInt().coerceIn(0, 99)
                                progressPercent.set(pct)
                            }
                        }
                        output.flush()
                    }
                }

                if (totalRead <= 0L) {
                    throw IllegalStateException("Downloaded update file is empty.")
                }
                if (expectedLength > 0L && totalRead != expectedLength) {
                    throw IllegalStateException("Update download was incomplete.")
                }

                if (sha.isNotEmpty()) {
                    val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
                    if (!actualSha.equals(sha, ignoreCase = true)) {
                        throw SecurityException("Update checksum verification failed.")
                    }
                }

                if (!verifyApk(context, partFile, "")) {
                    throw SecurityException("Downloaded file is not a valid SolarGuard APK.")
                }

                if (targetFile.exists()) {
                    targetFile.delete()
                }
                if (!partFile.renameTo(targetFile)) {
                    throw IllegalStateException("Could not finalize downloaded update file.")
                }

                progressPercent.set(100)
                return targetFile.absolutePath
            } finally {
                connection.disconnect()
            }
        } catch (error: Exception) {
            partFile.delete()
            progressPercent.set(0)
            throw error
        } finally {
            isDownloading.set(false)
        }
    }

    fun installApk(context: Context, apkPath: String): String {
        val dir = File(context.cacheDir, UPDATES_DIR_NAME).canonicalFile
        val apkFile = File(apkPath).canonicalFile
        require(apkFile.parentFile == dir && apkFile.isFile) {
            "Invalid update APK path."
        }
        require(verifyApk(context, apkFile, "")) {
            "Update APK failed verification."
        }
        if (!canInstallPackages(context)) {
            return "PERMISSION_REQUIRED"
        }

        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.updateprovider",
            apkFile
        )
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "STARTED"
    }

    private fun isTrustedRedirectHost(url: URL): Boolean {
        if (!url.protocol.equals("https", ignoreCase = true)) return false
        val host = url.host.lowercase()
        return host == "github.com" ||
            host == "objects.githubusercontent.com" ||
            host.endsWith(".github.com") ||
            host.endsWith(".githubusercontent.com")
    }

    private fun openTrustedConnection(startUrl: String): HttpURLConnection {
        var current = URL(startUrl)
        var redirects = 0
        while (true) {
            if (!isTrustedRedirectHost(current)) {
                throw SecurityException("Refusing untrusted redirect host: ${current.host}")
            }
            val conn = (current.openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                requestMethod = "GET"
                setRequestProperty("User-Agent", "SolarGuard-App")
                setRequestProperty("Accept", "application/vnd.android.package-archive, application/octet-stream")
            }
            val code = conn.responseCode
            if (code in listOf(301, 302, 303, 307, 308)) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) {
                    throw IllegalStateException("Redirect missing Location header.")
                }
                redirects += 1
                if (redirects > MAX_REDIRECTS) {
                    throw IllegalStateException("Too many redirects while downloading update.")
                }
                current = URL(current, location)
                continue
            }
            if (code != HttpURLConnection.HTTP_OK) {
                conn.disconnect()
                throw IllegalStateException("Download failed with HTTP $code.")
            }
            return conn
        }
    }

    private fun verifyApk(context: Context, file: File, expectedSha256: String): Boolean {
        if (!file.isFile || file.length() < 4L || file.length() > MAX_APK_BYTES) return false
        val header = ByteArray(4)
        file.inputStream().use { input ->
            if (input.read(header) != 4) return false
        }
        val isZip = header[0] == 'P'.code.toByte() &&
            header[1] == 'K'.code.toByte() &&
            header[2] == 3.toByte() &&
            header[3] == 4.toByte()
        if (!isZip) return false

        if (expectedSha256.isNotEmpty()) {
            val digest = MessageDigest.getInstance("SHA-256")
            val buf = ByteArray(16 * 1024)
            file.inputStream().use { input ->
                while (true) {
                    val n = input.read(buf)
                    if (n < 0) break
                    digest.update(buf, 0, n)
                }
            }
            val actual = digest.digest().joinToString("") { "%02x".format(it) }
            if (!actual.equals(expectedSha256, ignoreCase = true)) return false
        }

        val archiveInfo = context.packageManager.getPackageArchiveInfo(file.absolutePath, 0)
            ?: return false
        return archiveInfo.packageName == context.packageName
    }
}
