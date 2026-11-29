# JavaScript calls these methods by name when exporting blob downloads.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
