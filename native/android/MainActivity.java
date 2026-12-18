package APP_ID;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import android.view.View;

public class MainActivity extends BridgeActivity {
    private void hideStatusBar() {
    getWindow().setStatusBarColor(
        android.graphics.Color.TRANSPARENT
    );

    getWindow().getDecorView().setSystemUiVisibility(
        View.SYSTEM_UI_FLAG_FULLSCREEN
    );
}
    private long pendingDownloadId = -1;
    private Uri pendingInstallUri = null;
    private boolean permissionSettingsOpened = false;
    private BroadcastReceiver downloadReceiver;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        hideStatusBar();
        getBridge().getWebView().addJavascriptInterface(new Object() {
            @JavascriptInterface
            public String getVersion() {
                try {
                    PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                    return info.versionName == null ? "1.0.0" : info.versionName;
                } catch (Exception e) { return "1.0.0"; }
            }

            @JavascriptInterface
            public void downloadAndInstall(String url) {
                runOnUiThread(() -> startApkDownload(url));
            }

            @JavascriptInterface
            public void print() {
                runOnUiThread(() -> {
                    WebView web = getBridge().getWebView();
                    PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                    pm.print("girvi", web.createPrintDocumentAdapter("girvi"), new PrintAttributes.Builder().build());
                });
            }

            @JavascriptInterface
            public void share(String base64, String name) {
                try {
                    File file = new File(getCacheDir(), new File(name).getName());
                    try (FileOutputStream out = new FileOutputStream(file)) {
                        out.write(Base64.decode(base64, Base64.DEFAULT));
                    }
                    Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", file);
                    Intent send = new Intent(Intent.ACTION_SEND).setType("image/png")
                        .putExtra(Intent.EXTRA_STREAM, uri)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(send, "Share"));
                } catch (Exception e) {
                    android.util.Log.e("girvi", "share failed", e);
                }
            }
        }, "AndroidBridge");

        downloadReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) {
                long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                if (id != pendingDownloadId) return;
                DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                pendingInstallUri = dm.getUriForDownloadedFile(id);
                if (pendingInstallUri != null) openInstallerIfAllowed();
                else Toast.makeText(MainActivity.this, "APK download failed. Please try again.", Toast.LENGTH_LONG).show();
            }
        };
        IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(downloadReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(downloadReceiver, filter);
    }

    private void startApkDownload(String url) {
        try {
            if (url == null || !url.startsWith("https://")) {
                Toast.makeText(this, "Invalid update link", Toast.LENGTH_LONG).show(); return;
            }
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setTitle("Girvi App Update");
            request.setDescription("Downloading latest version...");
            request.setMimeType("application/vnd.android.package-archive");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "girvi-update.apk");
            DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
            pendingDownloadId = dm.enqueue(request);
            Toast.makeText(this, "Update download started. Notification check karein.", Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Toast.makeText(this, "Update download start nahi hua: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void openInstallerIfAllowed() {
        if (pendingInstallUri == null) return;
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            if (!permissionSettingsOpened) {
                permissionSettingsOpened = true;
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName()));
                settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(settings);
                Toast.makeText(this, "Install permission allow karke app me wapas aayein.", Toast.LENGTH_LONG).show();
            }
            return;
        }
        permissionSettingsOpened = false;
        Intent install = new Intent(Intent.ACTION_VIEW);
        install.setDataAndType(pendingInstallUri, "application/vnd.android.package-archive");
        install.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivity(install);
        pendingInstallUri = null;
    }

    @Override
public void onResume() {
    super.onResume();
    hideStatusBar();

    if (pendingInstallUri != null) {
        openInstallerIfAllowed();
    }
}

    @Override public void onDestroy() {
        if (downloadReceiver != null) {
            try { unregisterReceiver(downloadReceiver); } catch (Exception ignored) {}
        }
        super.onDestroy();
    }
}