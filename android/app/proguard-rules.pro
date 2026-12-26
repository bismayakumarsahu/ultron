# ULTRON Android ProGuard / R8 Rules
# Keeps OkHttp, org.json, and Android framework components used via reflection.

-keep class com.bismaya.ultron.calls.UltronCallScreeningService { *; }
-keep class com.bismaya.ultron.voice.UltronForegroundService { *; }
-keepattributes *Annotation*, Signature
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
