# Keep JavascriptInterface methods
-keepclassmembers class app.mimi.social.MainActivity$MimiAndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
