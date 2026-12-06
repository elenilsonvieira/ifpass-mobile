const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const AID_LIST_XML = `<?xml version="1.0" encoding="utf-8"?>
<host-apdu-service xmlns:android="http://schemas.android.com/apk/res/android"
                   android:description="@string/app_name"
                   android:requireDeviceUnlock="false">
  <aid-group android:category="other"
             android:description="@string/app_name">
    <!-- AID padrao NFC Forum Type 4 Tag (NDEF) lido pelo modulo PN532 -->
    <aid-filter android:name="D2760000850101" />
  </aid-group>
</host-apdu-service>
`;

function withHceNfc(config) {
  // 1. Configura AndroidManifest.xml (Permissao NFC, Feature HCE e HostApduService)
  config = withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;

    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const hasNfcPerm = manifest['uses-permission'].some(
      (p) => p.$?.['android:name'] === 'android.permission.NFC'
    );
    if (!hasNfcPerm) {
      manifest['uses-permission'].push({
        $: { 'android:name': 'android.permission.NFC' },
      });
    }

    manifest['uses-feature'] = manifest['uses-feature'] || [];
    const hasHceFeature = manifest['uses-feature'].some(
      (f) => f.$?.['android:name'] === 'android.hardware.nfc.hce'
    );
    if (!hasHceFeature) {
      manifest['uses-feature'].push({
        $: {
          'android:name': 'android.hardware.nfc.hce',
          'android:required': 'false',
        },
      });
    }

    const application = manifest.application?.[0];
    if (application) {
      application.service = application.service || [];
      const hasCardService = application.service.some(
        (s) => s.$?.['android:name'] === 'com.reactnativehce.services.CardService'
      );

      if (!hasCardService) {
        application.service.push({
          $: {
            'android:name': 'com.reactnativehce.services.CardService',
            'android:exported': 'true',
            'android:enabled': 'false',
            'android:permission': 'android.permission.BIND_NFC_SERVICE',
          },
          'intent-filter': [
            {
              action: [
                {
                  $: {
                    'android:name':
                      'android.nfc.cardemulation.action.HOST_APDU_SERVICE',
                  },
                },
              ],
              category: [
                {
                  $: {
                    'android:name': 'android.intent.category.DEFAULT',
                  },
                },
              ],
            },
          ],
          'meta-data': [
            {
              $: {
                'android:name': 'android.nfc.cardemulation.host_apdu_service',
                'android:resource': '@xml/aid_list',
              },
            },
          ],
        });
      }
    }

    return modConfig;
  });

  // 2. Cria res/xml/aid_list.xml e aplica patch de compatibilidade Gradle AGP 8+ no react-native-hce
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const xmlDir = path.join(
        projectRoot,
        'android',
        'app',
        'src',
        'main',
        'res',
        'xml'
      );
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(path.join(xmlDir, 'aid_list.xml'), AID_LIST_XML, 'utf8');

      const hceGradlePath = path.join(
        projectRoot,
        'node_modules',
        'react-native-hce',
        'android',
        'build.gradle'
      );
      if (fs.existsSync(hceGradlePath)) {
        let gradle = fs.readFileSync(hceGradlePath, 'utf8');
        if (!gradle.includes('namespace ')) {
          gradle = gradle.replace(
            'android {',
            'android {\n  namespace "com.reactnativehce"'
          );
        }
        gradle = gradle.replace(/jcenter\(\)/g, 'mavenCentral()');
        fs.writeFileSync(hceGradlePath, gradle, 'utf8');
      }

      return modConfig;
    },
  ]);

  return config;
}

module.exports = withHceNfc;
