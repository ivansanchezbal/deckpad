plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// En GitHub Actions: versionCode = número de ejecución del workflow
val buildNumber = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
val updateRepo = (project.findProperty("deckpad.repo") as String?) ?: "ivansanchezbal/deckpad"

android {
    namespace = "es.ivan.deckpad"
    compileSdk = 34
    defaultConfig {
        applicationId = "es.ivan.deckpad"
        minSdk = 21
        targetSdk = 34
        versionCode = buildNumber
        versionName = "0.2.$buildNumber"
        buildConfigField("String", "UPDATE_REPO", "\"$updateRepo\"")
    }
    signingConfigs {
        // Clave fija para que cada versión se instale encima de la anterior.
        create("deckpad") {
            storeFile = rootProject.file("deckpad.keystore")
            storePassword = System.getenv("DECKPAD_KS_PASS") ?: "deckpad"
            keyAlias = "deckpad"
            keyPassword = System.getenv("DECKPAD_KS_PASS") ?: "deckpad"
        }
    }
    buildTypes {
        getByName("debug") { signingConfig = signingConfigs.getByName("deckpad") }
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("deckpad")
        }
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
