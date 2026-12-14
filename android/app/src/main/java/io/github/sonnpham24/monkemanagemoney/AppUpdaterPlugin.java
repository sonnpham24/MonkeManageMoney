package io.github.sonnpham24.monkemanagemoney;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile String lastDownloadedApkPath = null;

    private HttpURLConnection openFollowingRedirects(String rawUrl) throws Exception {
        String current = rawUrl;
        for (int hop = 0; hop < 6; hop++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setRequestProperty("User-Agent", "MonkeManageMoney-Android");
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(60000);
            conn.setInstanceFollowRedirects(false);
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307
                || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new IllegalStateException("Redirect without Location header");
                }
                current = new URL(new URL(current), loc).toString();
                continue;
            }
            return conn;
        }
        throw new IllegalStateException("Too many redirects while downloading APK");
    }

    @PluginMethod
    public void downloadApk(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || url.trim().isEmpty()) {
            call.reject("Missing APK download url");
            return;
        }

        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                File updatesDir = new File(getContext().getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IllegalStateException("Cannot create updates cache dir");
                }
                File tmpFile = new File(updatesDir, "MonkeManageMoney-update.apk.tmp");
                File targetFile = new File(updatesDir, "MonkeManageMoney-update.apk");

                conn = openFollowingRedirects(url.trim());
                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    throw new IllegalStateException("HTTP " + status);
                }

                long totalBytes = conn.getContentLengthLong();
                long downloaded = 0;
                int lastPercent = -1;

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(tmpFile)) {
                    byte[] buf = new byte[16384];
                    int read;
                    while ((read = in.read(buf)) != -1) {
                        out.write(buf, 0, read);
                        downloaded += read;
                        if (totalBytes > 0) {
                            int pct = (int) Math.min(100, Math.round((downloaded * 100.0) / totalBytes));
                            if (pct != lastPercent && (pct % 2 == 0 || pct == 100)) {
                                lastPercent = pct;
                                JSObject progress = new JSObject();
                                progress.put("percent", pct);
                                notifyListeners("downloadProgress", progress);
                            }
                        }
                    }
                    out.flush();
                }

                if (targetFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    targetFile.delete();
                }
                if (!tmpFile.renameTo(targetFile)) {
                    throw new IllegalStateException("Failed to finalize APK file");
                }

                lastDownloadedApkPath = targetFile.getAbsolutePath();
                JSObject ret = new JSObject();
                ret.put("filePath", lastDownloadedApkPath);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("APK download failed: " + e.getMessage(), e);
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void installApk(PluginCall call) {
        String path = call.getString("filePath", lastDownloadedApkPath);
        if (path == null || path.trim().isEmpty()) {
            File fallback = new File(new File(getContext().getCacheDir(), "updates"), "MonkeManageMoney-update.apk");
            path = fallback.getAbsolutePath();
        }
        File apkFile = new File(path);
        if (!apkFile.exists()) {
            call.reject("Downloaded APK not found");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !getContext().getPackageManager().canRequestPackageInstalls()) {
            Intent permIntent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(permIntent);

            JSObject ret = new JSObject();
            ret.put("installed", false);
            ret.put("permissionRequired", true);
            call.resolve(ret);
            return;
        }

        Uri apkUri = FileProvider.getUriForFile(
            getContext(),
            getContext().getPackageName() + ".fileprovider",
            apkFile
        );
        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(installIntent);

        JSObject ret = new JSObject();
        ret.put("installed", true);
        ret.put("permissionRequired", false);
        call.resolve(ret);
    }
}

