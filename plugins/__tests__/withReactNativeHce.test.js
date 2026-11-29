const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const withReactNativeHce = require('../withReactNativeHce');

function createProject(aid = 'D2760000850101') {
  const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ifpass-hce-test-'));
  fs.writeFileSync(
    path.join(projectRoot, 'hce.config.json'),
    JSON.stringify({ aid })
  );
  return projectRoot;
}

function createManifestConfig(projectRoot) {
  return {
    modRequest: { projectRoot },
    modResults: {
      manifest: {
        'uses-permission': [],
        'uses-feature': [],
        application: [{ $: {}, service: [] }],
      },
    },
  };
}

describe('withReactNativeHce', () => {
  let projectRoot;

  beforeEach(() => {
    projectRoot = createProject();
  });

  afterEach(() => {
    fs.rmSync(projectRoot, { recursive: true, force: true });
  });

  it('registra a permissão NFC e o serviço HCE no manifesto Android', async () => {
    const config = withReactNativeHce({ name: 'test', slug: 'test', mods: {} });
    const manifestConfig = createManifestConfig(projectRoot);

    await config.mods.android.manifest(manifestConfig);

    expect(manifestConfig.modResults.manifest['uses-permission']).toContainEqual({
      $: { 'android:name': 'android.permission.NFC' },
    });
    expect(manifestConfig.modResults.manifest.application[0].service).toContainEqual(
      expect.objectContaining({
        $: {
          'android:name': 'com.reactnativehce.services.CardService',
          'android:enabled': 'false',
          'android:exported': 'true',
          'android:permission': 'android.permission.BIND_NFC_SERVICE',
        },
      })
    );
  });

  it('gera o arquivo XML com o AID NDEF suportado pela biblioteca', async () => {
    const config = withReactNativeHce({ name: 'test', slug: 'test', mods: {} });

    await config.mods.android.dangerous({
      modRequest: { projectRoot },
    });

    const aidFile = path.join(
      projectRoot,
      'android',
      'app',
      'src',
      'main',
      'res',
      'xml',
      'aid_list.xml'
    );
    expect(fs.readFileSync(aidFile, 'utf8')).toContain(
      '<aid-filter android:name="D2760000850101" />'
    );
  });

  it('falha explicitamente se a configuração usar um AID não suportado', async () => {
    fs.writeFileSync(
      path.join(projectRoot, 'hce.config.json'),
      JSON.stringify({ aid: 'A000000001' })
    );
    const config = withReactNativeHce({ name: 'test', slug: 'test', mods: {} });

    await expect(
      config.mods.android.dangerous({
        modRequest: { projectRoot },
      })
    ).rejects.toThrow(
      'react-native-hce 0.3.0 only handles the NDEF AID D2760000850101.'
    );
  });
});
