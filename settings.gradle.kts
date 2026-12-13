import com.android.build.api.dsl.SettingsExtension

pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

plugins {
    id("com.android.settings") version "9.4.0"
}

rootProject.name = "vpnmax"
include(":app")
include(":tunnel")

// Valores por defecto de AGP para todos los módulos (el módulo :tunnel necesita
// compileSdk y la versión de NDK para compilar el núcleo AmneziaWG con CMake).
configure<SettingsExtension> {
    buildToolsVersion = "36.0.0"
    compileSdk = 37
    minSdk = 26
    ndkVersion = "26.1.10909125"
}
