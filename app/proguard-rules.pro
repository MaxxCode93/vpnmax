# Reglas de R8 para VPN Max. Mantener vacío hasta la fase de ofuscación (F5).

# Tink (androidx.security-crypto) referencia anotaciones de errorprone que no se
# empaquetan en el APK; R8 solo necesita saber que no son un problema.
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**
