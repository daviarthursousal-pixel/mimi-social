package app.mimi.social;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.DisplayMetrics;
import android.view.WindowManager;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;

/**
 * Foreground Service keeping Mimi calls and MediaProjection screen sharing
 * alive when the user switches to other Android apps.
 */
public class MimiScreenShareService extends Service {
    public static final String ACTION_START_PROJECTION = "app.mimi.social.ACTION_START_PROJECTION";
    public static final String ACTION_STOP_PROJECTION = "app.mimi.social.ACTION_STOP_PROJECTION";
    public static final String ACTION_KEEPALIVE_START = "app.mimi.social.ACTION_KEEPALIVE_START";
    public static final String ACTION_KEEPALIVE_STOP = "app.mimi.social.ACTION_KEEPALIVE_STOP";
    public static final String EXTRA_RESULT_CODE = "resultCode";
    public static final String EXTRA_RESULT_DATA = "resultData";

    private static final String CHANNEL_ID = "mimi_call_channel";
    private static final int NOTIFICATION_ID = 4102;
    private static final int MAX_CAPTURE_DIM = 960;
    private static final long MIN_FRAME_INTERVAL_MS = 65L; // ~15 fps
    private static final long HEARTBEAT_INTERVAL_MS = 900L;

    public interface ServiceListener {
        void onProjectionStarted(int wsPort, int width, int height);
        void onProjectionStopped();
        void onProjectionError(String message);
    }

    private static volatile ServiceListener listener;
    private static volatile boolean projecting = false;

    public static void setListener(@Nullable ServiceListener serviceListener) {
        listener = serviceListener;
    }

    public static boolean isProjecting() {
        return projecting;
    }

    private MediaProjection mediaProjection;
    private MediaProjection.Callback projectionCallback;
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private HandlerThread captureThread;
    private Handler captureHandler;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private LocalFrameWsServer wsServer;
    private PowerManager.WakeLock wakeLock;
    private Bitmap reusableBitmap;

    private volatile boolean callKeepalive = false;
    private volatile long lastFrameSentMs = 0L;
    private int captureWidth = 540;
    private int captureHeight = 960;
    private int captureDpi = 240;

    private final Runnable heartbeatRunnable = new Runnable() {
        @Override
        public void run() {
            if (!projecting || wsServer == null) return;
            long now = System.currentTimeMillis();
            if (now - lastFrameSentMs >= HEARTBEAT_INTERVAL_MS) {
                wsServer.broadcastLastFrame();
                lastFrameSentMs = now;
            }
            if (captureHandler != null) {
                captureHandler.postDelayed(this, HEARTBEAT_INTERVAL_MS);
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        ensureNotificationChannel();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || intent.getAction() == null) {
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        switch (action) {
            case ACTION_START_PROJECTION:
                int resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED);
                Intent resultData = getParcelableExtraCompat(intent, EXTRA_RESULT_DATA);
                startScreenProjection(resultCode, resultData);
                break;

            case ACTION_STOP_PROJECTION:
                stopScreenProjection(true);
                if (!callKeepalive) {
                    stopForegroundCompat();
                    stopSelf();
                } else {
                    startForegroundForKeepalive();
                }
                break;

            case ACTION_KEEPALIVE_START:
                callKeepalive = true;
                if (!projecting) {
                    startForegroundForKeepalive();
                }
                acquireWakeLock();
                break;

            case ACTION_KEEPALIVE_STOP:
                callKeepalive = false;
                if (!projecting) {
                    releaseWakeLock();
                    stopForegroundCompat();
                    stopSelf();
                }
                break;
        }
        return START_NOT_STICKY;
    }

    @SuppressWarnings("deprecation")
    private static Intent getParcelableExtraCompat(Intent intent, String key) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(key, Intent.class);
        }
        return intent.getParcelableExtra(key);
    }

    private boolean hasMicPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED;
    }

    private void startForegroundWithType(Notification notification, int serviceTypes) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, serviceTypes);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void startForegroundForKeepalive() {
        if (!hasMicPermission()) {
            return;
        }
        Notification notif = buildNotification(false);
        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                : 0;
        startForegroundWithType(notif, type);
    }

    private void startScreenProjection(int resultCode, @Nullable Intent resultData) {
        if (resultCode != Activity.RESULT_OK || resultData == null) {
            notifyError("Permissão de captura de tela não concedida.");
            return;
        }

        // Android 14+ requires calling startForeground(MEDIA_PROJECTION) BEFORE getMediaProjection()
        int fgsType = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            fgsType = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && hasMicPermission()) {
                fgsType |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            }
        }
        startForegroundWithType(buildNotification(true), fgsType);
        acquireWakeLock();

        try {
            stopScreenProjection(false);

            wsServer = new LocalFrameWsServer();
            int wsPort = wsServer.start();

            MediaProjectionManager mpm =
                    (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            if (mpm == null) {
                throw new IllegalStateException("MediaProjectionManager indisponível.");
            }
            mediaProjection = mpm.getMediaProjection(resultCode, resultData);
            if (mediaProjection == null) {
                throw new IllegalStateException("Falha ao iniciar captura de tela do Android.");
            }

            captureThread = new HandlerThread("MimiScreenCapture");
            captureThread.start();
            captureHandler = new Handler(captureThread.getLooper());

            projectionCallback = new MediaProjection.Callback() {
                @Override
                public void onStop() {
                    mainHandler.post(() -> {
                        stopScreenProjection(true);
                        if (!callKeepalive) {
                            stopForegroundCompat();
                            stopSelf();
                        } else {
                            startForegroundForKeepalive();
                        }
                    });
                }
            };
            mediaProjection.registerCallback(projectionCallback, captureHandler);

            computeCaptureMetrics();
            imageReader = ImageReader.newInstance(
                    captureWidth, captureHeight, PixelFormat.RGBA_8888, 2);
            imageReader.setOnImageAvailableListener(reader -> processAvailableImage(reader), captureHandler);

            virtualDisplay = mediaProjection.createVirtualDisplay(
                    "MimiScreenShare",
                    captureWidth,
                    captureHeight,
                    captureDpi,
                    DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                    imageReader.getSurface(),
                    null,
                    captureHandler
            );

            projecting = true;
            lastFrameSentMs = 0L;
            captureHandler.postDelayed(heartbeatRunnable, HEARTBEAT_INTERVAL_MS);

            ServiceListener currentListener = listener;
            if (currentListener != null) {
                final int port = wsPort;
                final int w = captureWidth;
                final int h = captureHeight;
                mainHandler.post(() -> currentListener.onProjectionStarted(port, w, h));
            }
        } catch (Exception e) {
            stopScreenProjection(false);
            if (!callKeepalive) {
                stopForegroundCompat();
                stopSelf();
            }
            notifyError("Não foi possível iniciar a captura de tela: " + e.getMessage());
        }
    }

    private void computeCaptureMetrics() {
        DisplayMetrics metrics = new DisplayMetrics();
        WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        if (wm != null && wm.getDefaultDisplay() != null) {
            wm.getDefaultDisplay().getRealMetrics(metrics);
        } else {
            metrics = getResources().getDisplayMetrics();
        }
        int rawW = Math.max(1, metrics.widthPixels);
        int rawH = Math.max(1, metrics.heightPixels);
        captureDpi = Math.max(120, metrics.densityDpi);

        int maxRaw = Math.max(rawW, rawH);
        float scale = maxRaw > MAX_CAPTURE_DIM ? ((float) MAX_CAPTURE_DIM / maxRaw) : 1f;
        int w = Math.max(240, Math.round(rawW * scale));
        int h = Math.max(240, Math.round(rawH * scale));
        // Keep even dimensions for encoder/canvas friendliness
        captureWidth = w & ~1;
        captureHeight = h & ~1;
    }

    private void processAvailableImage(ImageReader reader) {
        if (!projecting) return;
        Image image = null;
        try {
            image = reader.acquireLatestImage();
            if (image == null) return;

            long now = System.currentTimeMillis();
            if (now - lastFrameSentMs < MIN_FRAME_INTERVAL_MS) {
                return;
            }

            Image.Plane[] planes = image.getPlanes();
            if (planes == null || planes.length == 0) return;

            Image.Plane plane = planes[0];
            ByteBuffer buffer = plane.getBuffer();
            int pixelStride = plane.getPixelStride();
            int rowStride = plane.getRowStride();
            int rowPadding = rowStride - pixelStride * captureWidth;
            int paddedWidth = captureWidth + (pixelStride > 0 ? rowPadding / pixelStride : 0);

            if (reusableBitmap == null
                    || reusableBitmap.getWidth() != paddedWidth
                    || reusableBitmap.getHeight() != captureHeight) {
                if (reusableBitmap != null) reusableBitmap.recycle();
                reusableBitmap = Bitmap.createBitmap(
                        paddedWidth, captureHeight, Bitmap.Config.ARGB_8888);
            }

            buffer.rewind();
            reusableBitmap.copyPixelsFromBuffer(buffer);

            Bitmap toCompress = paddedWidth == captureWidth
                    ? reusableBitmap
                    : Bitmap.createBitmap(reusableBitmap, 0, 0, captureWidth, captureHeight);

            ByteArrayOutputStream jpegOut = new ByteArrayOutputStream(65536);
            toCompress.compress(Bitmap.CompressFormat.JPEG, 68, jpegOut);
            if (toCompress != reusableBitmap) {
                toCompress.recycle();
            }

            if (wsServer != null) {
                wsServer.broadcastFrame(jpegOut.toByteArray());
                lastFrameSentMs = now;
            }
        } catch (Exception ignored) {
        } finally {
            if (image != null) {
                image.close();
            }
        }
    }

    private void stopScreenProjection(boolean notifyJs) {
        boolean wasProjecting = projecting;
        projecting = false;

        if (captureHandler != null) {
            captureHandler.removeCallbacks(heartbeatRunnable);
        }
        if (virtualDisplay != null) {
            virtualDisplay.release();
            virtualDisplay = null;
        }
        if (imageReader != null) {
            imageReader.setOnImageAvailableListener(null, null);
            imageReader.close();
            imageReader = null;
        }
        if (mediaProjection != null) {
            if (projectionCallback != null) {
                try {
                    mediaProjection.unregisterCallback(projectionCallback);
                } catch (Exception ignored) {
                }
                projectionCallback = null;
            }
            try {
                mediaProjection.stop();
            } catch (Exception ignored) {
            }
            mediaProjection = null;
        }
        if (captureThread != null) {
            captureThread.quitSafely();
            captureThread = null;
            captureHandler = null;
        }
        if (reusableBitmap != null) {
            reusableBitmap.recycle();
            reusableBitmap = null;
        }
        if (wsServer != null) {
            wsServer.stop();
            wsServer = null;
        }
        if (!callKeepalive) {
            releaseWakeLock();
        }
        if (notifyJs && wasProjecting) {
            ServiceListener currentListener = listener;
            if (currentListener != null) {
                mainHandler.post(currentListener::onProjectionStopped);
            }
        }
    }

    private void notifyError(String message) {
        ServiceListener currentListener = listener;
        if (currentListener != null) {
            mainHandler.post(() -> currentListener.onProjectionError(message));
        }
    }

    private void acquireWakeLock() {
        if (wakeLock == null) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK, "MimiSocial::ScreenShareLock");
                wakeLock.setReferenceCounted(false);
            }
        }
        if (wakeLock != null && !wakeLock.isHeld()) {
            wakeLock.acquire(4 * 60 * 60 * 1000L);
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
            }
        }
    }

    @SuppressWarnings("deprecation")
    private void stopForegroundCompat() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Chamadas e compartilhamento de tela",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Mantém chamadas de voz e compartilhamento de tela ativos em segundo plano no mimi.");
            channel.setShowBadge(false);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                nm.createNotificationChannel(channel);
            }
        }
    }

    private Notification buildNotification(boolean isScreenSharing) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
                this,
                0,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(isScreenSharing ? "mimi · Compartilhando tela" : "mimi · Chamada ativa")
                .setContentText(
                        isScreenSharing
                                ? "Sua tela está sendo transmitida em segundo plano"
                                : "Chamada em andamento em segundo plano"
                )
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setContentIntent(openPending);

        if (isScreenSharing) {
            Intent stopIntent = new Intent(this, MimiScreenShareService.class);
            stopIntent.setAction(ACTION_STOP_PROJECTION);
            PendingIntent stopPending = PendingIntent.getService(
                    this,
                    1,
                    stopIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            builder.addAction(0, "Parar", stopPending);
        }

        return builder.build();
    }

    @Override
    public void onDestroy() {
        stopScreenProjection(false);
        releaseWakeLock();
        super.onDestroy();
    }
}
