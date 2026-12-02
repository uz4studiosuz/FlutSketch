"""Turns `flutter create --platforms android` output into the FlutSketch Player app.

Usage (from the build folder that holds the copied lib/ and pubspec.yaml):
    flutter create --org uz.flutsketch --project-name flutsketch --platforms android .
    python3 android_setup.py
"""
import pathlib
import re
import shutil

root = pathlib.Path(".")
manifest = root / "android/app/src/main/AndroidManifest.xml"
m = manifest.read_text(encoding="utf8")

# App name, network (also plain http for a studio on the local network) & camera for QR connect.
m = re.sub(r'android:label="[^"]*"', 'android:label="FlutSketch Player"', m, count=1)
if "android.permission.INTERNET" not in m:
    m = m.replace("<application", '<uses-permission android:name="android.permission.INTERNET"/>\n    <application', 1)
if "android.permission.CAMERA" not in m:
    m = m.replace("<application", '<uses-permission android:name="android.permission.CAMERA"/>\n    <application', 1)
if "usesCleartextTraffic" not in m:
    m = m.replace("<application", '<application android:usesCleartextTraffic="true"', 1)

# Deep links from the studio QR page: flutsketch://live/<CODE>?h=<host>
link = """
            <meta-data android:name="flutter_deeplinking_enabled" android:value="true" />
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="flutsketch" android:host="live" />
            </intent-filter>"""
if 'android:scheme="flutsketch"' not in m:
    i = m.index("</activity>")
    m = m[:i] + link.lstrip("\n") + "\n        " + m[i:]
manifest.write_text(m, encoding="utf8")

# Its own application id, so it installs next to apps built from the studio.
gradle = root / "android/app/build.gradle.kts"
g = gradle.read_text(encoding="utf8")
g = re.sub(r'applicationId\s*=\s*"[^"]*"', 'applicationId = "uz.flutsketch.player"', g, count=1)
gradle.write_text(g, encoding="utf8")

# Launcher icon.
icon = pathlib.Path(__file__).with_name("icon.png")
if icon.exists():
    for d in (root / "android/app/src/main/res").glob("mipmap-*"):
        shutil.copy(icon, d / "ic_launcher.png")
print("FlutSketch Player android setup: ok")
