import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "com.wanderingoath.litertpoc"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.wanderingoath.litertpoc"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "0.1-poc"
    }
    sourceSets["main"].assets.srcDir(rootProject.file("shared"))
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}
dependencies {
    implementation("com.google.ai.edge.litertlm:litertlm-android:0.18.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    implementation("androidx.activity:activity-ktx:1.12.0")
}
