import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "com.wanderingoath.llamapoc"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.wanderingoath.llamapoc"
        minSdk = 34
        targetSdk = 36
        versionCode = 1
        versionName = "0.1-poc"
        ndk { abiFilters += listOf("arm64-v8a") }
    }
    sourceSets["main"].assets.srcDir(rootProject.file("shared"))
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    packaging { jniLibs { useLegacyPackaging = false } }
}
kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}
dependencies {
    implementation("androidx.activity:activity-ktx:1.12.0")
}
