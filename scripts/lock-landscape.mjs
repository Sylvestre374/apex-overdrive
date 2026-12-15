/* Verrouille le paysage dans les projets natifs générés par Capacitor (Android et iOS).
   À lancer après `npx cap add android|ios` ; `npm run cap:sync` l'exécute automatiquement. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const android = "android/app/src/main/AndroidManifest.xml";
if (existsSync(android)) {
  let s = readFileSync(android, "utf8");
  s = s.replace(/\s+android:screenOrientation="[^"]*"/g, "");
  s = s.replace(/<activity\b/, '<activity android:screenOrientation="sensorLandscape"');
  writeFileSync(android, s);
  console.log("Android : paysage verrouillé");
}

const plist = "ios/App/App/Info.plist";
if (existsSync(plist)) {
  let s = readFileSync(plist, "utf8");
  const land = "<array>\n\t\t<string>UIInterfaceOrientationLandscapeLeft</string>\n\t\t<string>UIInterfaceOrientationLandscapeRight</string>\n\t</array>";
  s = s.replace(/(<key>UISupportedInterfaceOrientations(?:~ipad)?<\/key>\s*)<array>[\s\S]*?<\/array>/g, `$1${land}`);
  writeFileSync(plist, s);
  console.log("iOS : paysage verrouillé");
}
