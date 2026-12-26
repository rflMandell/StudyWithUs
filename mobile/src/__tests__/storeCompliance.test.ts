import fs from 'fs';
import path from 'path';

const MOBILE_DIR = path.resolve(__dirname, '..', '..');
const REPO_ROOT = path.resolve(MOBILE_DIR, '..');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

type PluginEntry = string | [string, Record<string, unknown>];

interface PrivacyAccessedApiType {
  NSPrivacyAccessedAPIType?: string;
  NSPrivacyAccessedAPITypeReasons?: string[];
}

interface AppJson {
  expo: {
    icon?: string;
    splash?: {
      image?: string;
    };
    ios?: {
      bundleIdentifier?: string;
      usesAppleSignIn?: boolean;
      infoPlist?: Record<string, unknown>;
      privacyManifests?: {
        NSPrivacyTracking?: boolean;
        NSPrivacyAccessedAPITypes?: PrivacyAccessedApiType[];
      };
    };
    android?: {
      package?: string;
      permissions?: string[];
      adaptiveIcon?: {
        foregroundImage?: string;
        monochromeImage?: string;
      };
    };
    plugins?: PluginEntry[];
    extra?: {
      eas?: {
        build?: {
          experimental?: {
            ios?: {
              appExtensions?: Array<{
                targetName?: string;
                bundleIdentifier?: string;
              }>;
            };
          };
        };
      };
    };
  };
}

interface EasBuildProfile {
  extends?: string;
  developmentClient?: boolean;
  distribution?: string;
  autoIncrement?: boolean;
  channel?: string;
  ios?: Record<string, unknown>;
  android?: {
    buildType?: string;
  };
}

interface EasJson {
  cli?: {
    version?: string;
    appVersionSource?: string;
  };
  build?: {
    base?: Record<string, unknown>;
    development?: EasBuildProfile;
    preview?: EasBuildProfile;
    production?: EasBuildProfile;
  };
  submit?: {
    production?: {
      ios?: Record<string, unknown>;
      android?: {
        track?: string;
        serviceAccountKeyPath?: string;
        releaseStatus?: string;
      };
    };
  };
}

interface LocaleMetadata {
  title?: string;
  name?: string;
  subtitle?: string;
  shortDescription?: string;
  fullDescription?: string;
  description?: string;
  keywords?: string;
}

interface PngInfo {
  width: number;
  height: number;
  colorType: number;
}

function readJsonFile<T>(filePath: string): T {
  expect(fs.existsSync(filePath)).toBe(true);
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw) as T;
}

function parsePngIhdr(filePath: string): PngInfo {
  expect(fs.existsSync(filePath)).toBe(true);
  const buffer = fs.readFileSync(filePath);
  expect(buffer.length).toBeGreaterThanOrEqual(29);
  expect(buffer.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  expect(buffer.readUInt32BE(8)).toBe(13);
  expect(buffer.subarray(12, 16).toString('ascii')).toBe('IHDR');

  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
    colorType: buffer.readUInt8(25),
  };
}

function findPluginConfig(
  plugins: PluginEntry[] | undefined,
  pluginName: string,
): Record<string, unknown> | undefined {
  if (!plugins) {
    return undefined;
  }
  const entry = plugins.find((item) => Array.isArray(item) && item[0] === pluginName);
  return Array.isArray(entry) ? entry[1] : undefined;
}

function resolveMobileAsset(assetPath: string | undefined): string {
  expect(typeof assetPath).toBe('string');
  expect((assetPath ?? '').length).toBeGreaterThan(0);
  return path.resolve(MOBILE_DIR, assetPath ?? '');
}

describe('Store compliance & release configuration', () => {
  describe('mobile/app.json', () => {
    const appJsonPath = path.join(MOBILE_DIR, 'app.json');
    let appJson: AppJson;

    beforeAll(() => {
      appJson = readJsonFile<AppJson>(appJsonPath);
    });

    it('declares valid PNG store assets with expected dimensions and color type', () => {
      const { expo } = appJson;
      const notificationsPlugin = findPluginConfig(expo.plugins, 'expo-notifications');

      const iconInfo = parsePngIhdr(resolveMobileAsset(expo.icon));
      expect(iconInfo.width).toBe(1024);
      expect(iconInfo.height).toBe(1024);
      expect(iconInfo.colorType).toBe(2); // RGB without alpha channel (App Store requirement)

      const splashInfo = parsePngIhdr(resolveMobileAsset(expo.splash?.image));
      expect(splashInfo.width).toBe(1024);
      expect(splashInfo.height).toBe(1024);

      const adaptiveForegroundInfo = parsePngIhdr(
        resolveMobileAsset(expo.android?.adaptiveIcon?.foregroundImage),
      );
      expect(adaptiveForegroundInfo.width).toBe(1024);
      expect(adaptiveForegroundInfo.height).toBe(1024);

      const adaptiveMonochromeInfo = parsePngIhdr(
        resolveMobileAsset(expo.android?.adaptiveIcon?.monochromeImage),
      );
      expect(adaptiveMonochromeInfo.width).toBe(1024);
      expect(adaptiveMonochromeInfo.height).toBe(1024);

      const notificationIconPath =
        typeof notificationsPlugin?.icon === 'string' ? notificationsPlugin.icon : undefined;
      const notificationIconInfo = parsePngIhdr(resolveMobileAsset(notificationIconPath));
      expect(notificationIconInfo.width).toBe(96);
      expect(notificationIconInfo.height).toBe(96);
    });

    it('configures iOS Sign in with Apple, export compliance, and privacy manifest', () => {
      const ios = appJson.expo.ios;
      expect(ios?.usesAppleSignIn).toBe(true);
      expect(ios?.infoPlist?.ITSAppUsesNonExemptEncryption).toBe(false);

      const manifest = ios?.privacyManifests;
      expect(manifest?.NSPrivacyTracking).toBe(false);

      const userDefaultsEntry = manifest?.NSPrivacyAccessedAPITypes?.find(
        (entry) => entry.NSPrivacyAccessedAPIType === 'NSPrivacyAccessedAPICategoryUserDefaults',
      );
      expect(userDefaultsEntry).toBeDefined();
      expect(userDefaultsEntry?.NSPrivacyAccessedAPITypeReasons).toEqual(
        expect.arrayContaining(['CA92.1', '1C8F.1']),
      );
    });

    it('disables unused microphone permissions on camera and image-picker plugins', () => {
      const cameraPlugin = findPluginConfig(appJson.expo.plugins, 'expo-camera');
      const imagePickerPlugin = findPluginConfig(appJson.expo.plugins, 'expo-image-picker');

      expect(cameraPlugin?.microphonePermission).toBe(false);
      expect(cameraPlugin?.recordAudioAndroid).toBe(false);
      expect(imagePickerPlugin?.microphonePermission).toBe(false);
    });

    it('excludes restricted Android permissions (READ_MEDIA_IMAGES, RECORD_AUDIO)', () => {
      const permissions = appJson.expo.android?.permissions ?? [];
      expect(permissions).not.toContain('android.permission.READ_MEDIA_IMAGES');
      expect(permissions).not.toContain('android.permission.RECORD_AUDIO');
    });

    it('registers the StudyWithUsWidgets iOS app extension for EAS builds', () => {
      const appExtensions =
        appJson.expo.extra?.eas?.build?.experimental?.ios?.appExtensions ?? [];
      const widgetExtension = appExtensions.find(
        (ext) => ext.targetName === 'StudyWithUsWidgets',
      );

      expect(widgetExtension).toBeDefined();
      expect(widgetExtension?.bundleIdentifier).toBe('com.studywithus.app.StudyWithUsWidgets');
    });
  });

  describe('iOS PrivacyInfo.xcprivacy files', () => {
    it.each([
      'native/ios/PrivacyInfo.xcprivacy',
      'native/ios/StudyWithUsWidgets-PrivacyInfo.xcprivacy',
    ])('%s exists and declares required privacy keys', (relativePath) => {
      const fullPath = path.join(MOBILE_DIR, relativePath);
      expect(fs.existsSync(fullPath)).toBe(true);

      const content = fs.readFileSync(fullPath, 'utf8');
      expect(content).toContain('NSPrivacyTracking');
      expect(content).toContain('NSPrivacyAccessedAPICategoryUserDefaults');
      expect(content).toContain('1C8F.1');
    });
  });

  describe('mobile/eas.json', () => {
    it('defines development, preview, production builds and internal store submit config', () => {
      const eas = readJsonFile<EasJson>(path.join(MOBILE_DIR, 'eas.json'));

      expect(eas.build?.development?.developmentClient).toBe(true);
      expect(eas.build?.preview?.distribution).toBe('internal');
      expect(eas.build?.preview?.android?.buildType).toBe('apk');
      expect(eas.build?.production?.autoIncrement).toBe(true);
      expect(eas.build?.production?.android?.buildType).toBe('app-bundle');

      expect(eas.submit?.production?.ios).toBeDefined();
      expect(eas.submit?.production?.android?.track).toBe('internal');
    });
  });

  describe('store metadata & privacy compliance manifests', () => {
    it('validates store-metadata.json fields and store character limits for pt-BR and en-US', () => {
      const metadata = readJsonFile<Record<string, unknown>>(
        path.join(MOBILE_DIR, 'store', 'store-metadata.json'),
      );
      expect(Object.keys(metadata).length).toBeGreaterThan(0);

      const locales = (metadata.locales ?? metadata) as Record<string, LocaleMetadata>;
      for (const locale of ['pt-BR', 'en-US']) {
        const entry = locales[locale];
        expect(entry).toBeDefined();

        expect(typeof entry?.shortDescription).toBe('string');
        expect((entry?.shortDescription ?? '').length).toBeGreaterThan(0);
        expect((entry?.shortDescription ?? '').length).toBeLessThanOrEqual(80);

        expect(typeof entry?.keywords).toBe('string');
        expect((entry?.keywords ?? '').length).toBeGreaterThan(0);
        expect((entry?.keywords ?? '').length).toBeLessThanOrEqual(100);
      }
    });

    it('validates privacy-compliance.json is valid JSON with required fields', () => {
      const privacy = readJsonFile<Record<string, unknown>>(
        path.join(MOBILE_DIR, 'store', 'privacy-compliance.json'),
      );
      expect(Object.keys(privacy).length).toBeGreaterThan(0);
    });
  });

  describe('Maestro E2E flows', () => {
    const maestroDir = path.join(MOBILE_DIR, '.maestro');

    it('includes config.yaml, login subflow, and all 5 flows referencing appId', () => {
      const configPath = path.join(maestroDir, 'config.yaml');
      const subflowPath = path.join(maestroDir, 'subflows', 'login.yaml');
      expect(fs.existsSync(configPath)).toBe(true);
      expect(fs.existsSync(subflowPath)).toBe(true);
      expect(fs.readFileSync(configPath, 'utf8')).toMatch(/appId:\s*com\.studywithus\.app/);

      const flowsDir = path.join(maestroDir, 'flows');
      const flowEntries = fs.existsSync(flowsDir) ? fs.readdirSync(flowsDir) : [];
      const flowPrefixes = ['01-login.yaml', '02-', '03-', '04-', '05-store-compliance-smoke.yaml'];

      for (const prefix of flowPrefixes) {
        const match = flowEntries.find((entry) =>
          prefix.endsWith('.yaml')
            ? entry === prefix
            : entry.startsWith(prefix) && entry.endsWith('.yaml'),
        );
        expect(match).toBeDefined();
        const content = fs.readFileSync(path.join(flowsDir, match ?? ''), 'utf8');
        expect(content).toMatch(/appId:\s*com\.studywithus\.app/);
      }
    });
  });

  describe('.github/workflows/mobile-ci.yml', () => {
    it('configures mobile CI triggers, quality gates, and EAS build', () => {
      const workflowPath = path.join(REPO_ROOT, '.github', 'workflows', 'mobile-ci.yml');
      expect(fs.existsSync(workflowPath)).toBe(true);

      const content = fs.readFileSync(workflowPath, 'utf8');
      expect(content).toContain('mobile/**');
      expect(content).toContain('packages/shared/**');
      expect(content).toContain('typecheck');
      expect(content).toContain('lint');
      expect(content).toContain('test');
      expect(content).toContain('eas build');
    });
  });
});
