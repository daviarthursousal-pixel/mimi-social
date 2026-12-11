package app.mimi.social;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends AppCompatActivity implements MimiScreenShareService.ServiceListener {
    private static final String APP_URL = "https://mimi-social.vercel.app";

    private WebView webView;
    private volatile boolean callActive = false;

    private ValueCallback<Uri[]> pendingFileCallback;
    private PermissionRequest pendingWebPermissionRequest;

    private ActivityResultLauncher<Intent> fileChooserLauncher;
    private ActivityResultLauncher<Intent> screenCaptureLauncher;
    private ActivityResultLauncher<String[]> runtimePermissionsLauncher;
    private ActivityResultLauncher<String> notificationPermissionLauncher;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        MimiScreenShareService.setListener(this);
        registerLaunchers();

        webView = new WebView(this);
        setContentView(webView);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);

        // Strip WebView token "; wv" so OAuth flows (Google/Discord) work smoothly
        String defaultUa = settings.getUserAgentString();
        if (defaultUa != null) {
            settings.setUserAgentString(
                    defaultUa.replace("; wv)", ")").replace("Version/4.0 ", "")
            );
        }

        webView.addJavascriptInterface(new MimiAndroidBridge(), "MimiAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme();
                if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {
                    }
                    return true;
                }
                String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
                boolean keepInApp =
                        host.endsWith("mimi-social.vercel.app")
                                || host.endsWith(".vercel.app")
                                || host.endsWith("supabase.co")
                                || host.endsWith("google.com")
                                || host.endsWith("discord.com")
                                || host.endsWith("discordapp.com");
                if (keepInApp) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> handleWebPermissionRequest(request));
            }

            @Override
            public boolean onShowFileChooser(
                    WebView webView,
                    ValueCallback<Uri[]> filePathCallback,
                    FileChooserParams fileChooserParams
            ) {
                if (pendingFileCallback != null) {
                    pendingFileCallback.onReceiveValue(null);
                }
                pendingFileCallback = filePathCallback;

                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                String[] acceptTypes = fileChooserParams != null ? fileChooserParams.getAcceptTypes() : null;
                boolean hasVideo = false;
                boolean hasImage = false;
                if (acceptTypes != null) {
                    for (String t : acceptTypes) {
                        if (t == null) continue;
                        if (t.contains("video")) hasVideo = true;
                        if (t.contains("image")) hasImage = true;
                    }
                }
                if (hasImage && !hasVideo) {
                    intent.setType("image/*");
                } else if (hasVideo && !hasImage) {
                    intent.setType("video/*");
                } else {
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "video/*"});
                }
                if (fileChooserParams != null && fileChooserParams.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }

                try {
                    fileChooserLauncher.launch(Intent.createChooser(intent, "Selecionar mídia"));
                    return true;
                } catch (Exception e) {
                    pendingFileCallback = null;
                    return false;
                }
            }
        });

        webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            if (url != null && url.startsWith("http")) {
                try {
                    DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                    req.setMimeType(mimetype);
                    req.addRequestHeader("User-Agent", userAgent);
                    req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    String fileName = URLUtil.guessFileName(url, contentDisposition, mimetype);
                    req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
                    DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(req);
                        Toast.makeText(this, "Baixando " + fileName, Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception ignored) {
                }
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else if (callActive || MimiScreenShareService.isProjecting()) {
                    // Keep call/screen-share alive in background instead of closing
                    moveTaskToBack(true);
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(APP_URL);
        }
    }

    private void registerLaunchers() {
        fileChooserLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    ValueCallback<Uri[]> callback = pendingFileCallback;
                    pendingFileCallback = null;
                    if (callback == null) return;

                    Uri[] uris = null;
                    if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                        Intent data = result.getData();
                        if (data.getClipData() != null) {
                            ClipData clip = data.getClipData();
                            uris = new Uri[clip.getItemCount()];
                            for (int i = 0; i < clip.getItemCount(); i++) {
                                uris[i] = clip.getItemAt(i).getUri();
                            }
                        } else if (data.getData() != null) {
                            uris = new Uri[]{data.getData()};
                        }
                    }
                    callback.onReceiveValue(uris);
                }
        );

        screenCaptureLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(),
                result -> {
                    if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                        Intent serviceIntent = new Intent(this, MimiScreenShareService.class);
                        serviceIntent.setAction(MimiScreenShareService.ACTION_START_PROJECTION);
                        serviceIntent.putExtra(MimiScreenShareService.EXTRA_RESULT_CODE, result.getResultCode());
                        serviceIntent.putExtra(MimiScreenShareService.EXTRA_RESULT_DATA, result.getData());
                        ContextCompat.startForegroundService(this, serviceIntent);
                    } else {
                        emitToJs("window.__mimiNativeScreenError && window.__mimiNativeScreenError("
                                + JSONObject.quote("Compartilhamento de tela cancelado.") + ")");
                    }
                }
        );

        runtimePermissionsLauncher = registerForActivityResult(
                new ActivityResultContracts.RequestMultiplePermissions(),
                grants -> {
                    PermissionRequest pending = pendingWebPermissionRequest;
                    pendingWebPermissionRequest = null;
                    if (pending == null) return;
                    grantWebRequestIfAllowed(pending);
                }
        );

        notificationPermissionLauncher = registerForActivityResult(
                new ActivityResultContracts.RequestPermission(),
                granted -> launchScreenCapturePrompt()
        );
    }

    private void handleWebPermissionRequest(PermissionRequest request) {
        List<String> needed = new ArrayList<>();
        for (String res : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)
                    && ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.RECORD_AUDIO);
            }
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)
                    && ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.CAMERA);
            }
        }
        if (needed.isEmpty()) {
            request.grant(request.getResources());
        } else {
            if (pendingWebPermissionRequest != null) {
                pendingWebPermissionRequest.deny();
            }
            pendingWebPermissionRequest = request;
            runtimePermissionsLauncher.launch(needed.toArray(new String[0]));
        }
    }

    private void grantWebRequestIfAllowed(PermissionRequest request) {
        List<String> grantedResources = new ArrayList<>();
        for (String res : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)
                    && ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                    == PackageManager.PERMISSION_GRANTED) {
                grantedResources.add(res);
            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)
                    && ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                    == PackageManager.PERMISSION_GRANTED) {
                grantedResources.add(res);
            }
        }
        if (!grantedResources.isEmpty()) {
            request.grant(grantedResources.toArray(new String[0]));
        } else {
            request.deny();
        }
    }

    private void launchScreenCapturePrompt() {
        MediaProjectionManager mpm =
                (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (mpm == null) {
            emitToJs("window.__mimiNativeScreenError && window.__mimiNativeScreenError("
                    + JSONObject.quote("MediaProjection indisponível neste aparelho.") + ")");
            return;
        }
        screenCaptureLauncher.launch(mpm.createScreenCaptureIntent());
    }

    private void emitToJs(String script) {
        if (webView == null) return;
        runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(script, null);
            }
        });
    }

    @Override
    public void onProjectionStarted(int wsPort, int width, int height) {
        emitToJs("window.__mimiNativeScreenReady && window.__mimiNativeScreenReady("
                + wsPort + "," + width + "," + height + ")");
    }

    @Override
    public void onProjectionStopped() {
        emitToJs("window.__mimiNativeScreenStopped && window.__mimiNativeScreenStopped()");
    }

    @Override
    public void onProjectionError(String message) {
        emitToJs("window.__mimiNativeScreenError && window.__mimiNativeScreenError("
                + JSONObject.quote(message != null ? message : "Erro no compartilhamento de tela.") + ")");
    }

    @Override
    protected void onPause() {
        super.onPause();
        // Keep WebView JS/WebRTC/WebSocket timers running in background during calls or screen share
        if ((callActive || MimiScreenShareService.isProjecting()) && webView != null) {
            webView.resumeTimers();
        }
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onStop() {
        super.onStop();
        if ((callActive || MimiScreenShareService.isProjecting()) && webView != null) {
            webView.resumeTimers();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onDestroy() {
        MimiScreenShareService.setListener(null);
        if (isFinishing()) {
            Intent stopIntent = new Intent(this, MimiScreenShareService.class);
            stopIntent.setAction(MimiScreenShareService.ACTION_STOP_PROJECTION);
            startService(stopIntent);
        }
        super.onDestroy();
    }

    public final class MimiAndroidBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public void startScreenShare() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                        && ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS);
                } else {
                    launchScreenCapturePrompt();
                }
            });
        }

        @JavascriptInterface
        public void stopScreenShare() {
            runOnUiThread(() -> {
                Intent stopIntent = new Intent(MainActivity.this, MimiScreenShareService.class);
                stopIntent.setAction(MimiScreenShareService.ACTION_STOP_PROJECTION);
                startService(stopIntent);
            });
        }

        @JavascriptInterface
        public void setCallActive(boolean active) {
            callActive = active;
            runOnUiThread(() -> {
                Intent intent = new Intent(MainActivity.this, MimiScreenShareService.class);
                intent.setAction(
                        active
                                ? MimiScreenShareService.ACTION_KEEPALIVE_START
                                : MimiScreenShareService.ACTION_KEEPALIVE_STOP
                );
                if (active) {
                    boolean hasMic = ContextCompat.checkSelfPermission(
                            MainActivity.this, Manifest.permission.RECORD_AUDIO)
                            == PackageManager.PERMISSION_GRANTED;
                    if (hasMic) {
                        ContextCompat.startForegroundService(MainActivity.this, intent);
                    }
                } else {
                    startService(intent);
                }
            });
        }
    }
}
