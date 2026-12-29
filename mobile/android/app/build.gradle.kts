// How the Android app is built and which libraries it uses.
plugins {
    id("com.android.application")
}

val lynxVersion = "4.3.0"

android {
    namespace = "uz.dokonim.app"
    compileSdk = 36
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "uz.dokonim.app"
        minSdk = 24
        targetSdk = 36
        versionCode = 6
        versionName = "0.1.5"
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        debug {
            // Another name, so the data of a test shop never meets the real server.
            applicationIdSuffix = ".sinov"
            // 10.0.2.2 is this computer, seen from inside the emulator. A real phone in the same Wi-Fi needs
            // the address of the computer there: ./gradlew assembleDebug -PtestHost=192.168.1.5
            val testHost = providers.gradleProperty("testHost").getOrElse("10.0.2.2")
            buildConfigField("String", "API_URL", "\"http://$testHost:8000\"")
            buildConfigField("String", "SITE_URL", "\"http://$testHost:5173\"")
        }
        release {
            buildConfigField("String", "API_URL", "\"https://api.dokonim.bahodirbek.uz\"")
            // The website with the customers' own pages.
            buildConfigField("String", "SITE_URL", "\"https://dokonim-tau.vercel.app\"")
            // For trying on real phones. A version for everybody needs the owner's own key (docs/TODO.md).
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    packaging {
        // The file has the engine for all kinds of processors (ARM and Intel), so it opens on every phone, on a tablet
        // and in Waydroid. Packed, all four take less space than two of them did before.
        jniLibs.useLegacyPackaging = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // The Lynx engine: draws the pages that are written in JavaScript.
    implementation("org.lynxsdk.lynx:lynx:$lynxVersion")
    implementation("org.lynxsdk.lynx:lynx-jssdk:$lynxVersion")
    implementation("org.lynxsdk.lynx:lynx-trace:$lynxVersion")
    implementation("org.lynxsdk.lynx:primjs:$lynxVersion")
    // Its helpers: messages in the log and requests to the server.
    implementation("org.lynxsdk.lynx:lynx-service-log:$lynxVersion")
    implementation("org.lynxsdk.lynx:lynx-service-http:$lynxVersion")
    implementation("com.squareup.okhttp3:okhttp:4.9.0")
    // Text fields and icons.
    implementation("org.lynxsdk.lynx:xelement-input:$lynxVersion")
    implementation("org.lynxsdk.lynx:xelement-svg:$lynxVersion")
    // 1.0.0, because 0.0.2 has no files for the emulator (x86_64).
    implementation("org.lynxsdk.lynx:servalsvg:1.0.0")
    // Lynx asks for very old versions of these; the build tools accept only newer ones.
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.core:core:1.16.0")
    // Reads barcodes with the camera.
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")
}
