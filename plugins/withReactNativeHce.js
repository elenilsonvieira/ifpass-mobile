const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withDangerousMod,
} = require('@expo/config-plugins');

const SERVICE_NAME = 'com.reactnativehce.services.CardService';
const SERVICE_ACTION = 'android.nfc.cardemulation.action.HOST_APDU_SERVICE';
const SERVICE_METADATA = 'android.nfc.cardemulation.host_apdu_service';

function ensureManifestEntry(entries, name, attributes) {
  const existing = entries.find((entry) => entry.$['android:name'] === name);
  if (!existing) {
    entries.push({ $: { 'android:name': name, ...attributes } });
  }
}

module.exports = function withReactNativeHce(config) {
  config = withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    manifest['uses-feature'] = manifest['uses-feature'] || [];
    ensureManifestEntry(manifest['uses-permission'], 'android.permission.NFC');
    ensureManifestEntry(manifest['uses-feature'], 'android.hardware.nfc.hce', {
      'android:required': 'false',
    });

    const application = manifest.application && manifest.application[0];
    if (!application) {
      throw new Error('Android manifest is missing its application element.');
    }

    application.service = application.service || [];
    if (!application.service.some((service) => service.$['android:name'] === SERVICE_NAME)) {
      application.service.push({
        $: {
          'android:name': SERVICE_NAME,
          'android:enabled': 'false',
          'android:exported': 'true',
          'android:permission': 'android.permission.BIND_NFC_SERVICE',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': SERVICE_ACTION } }],
            category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': SERVICE_METADATA,
              'android:resource': '@xml/aid_list',
            },
          },
        ],
      });
    }

    return config;
  });

  return withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const { aid } = JSON.parse(
        fs.readFileSync(path.join(projectRoot, 'hce.config.json'), 'utf8')
      );
      if (aid !== 'D2760000850101') {
        throw new Error(
          'react-native-hce 0.3.0 only handles the NDEF AID D2760000850101.'
        );
      }

      const xmlDirectory = path.join(
        projectRoot,
        'android',
        'app',
        'src',
        'main',
        'res',
        'xml'
      );
      fs.mkdirSync(xmlDirectory, { recursive: true });
      fs.writeFileSync(
        path.join(xmlDirectory, 'aid_list.xml'),
        `<?xml version="1.0" encoding="utf-8"?>
<host-apdu-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/app_name"
    android:requireDeviceUnlock="false">
  <aid-group android:category="other" android:description="@string/app_name">
    <aid-filter android:name="${aid}" />
  </aid-group>
</host-apdu-service>
`,
        'utf8'
      );

      return config;
    },
  ]);
};
