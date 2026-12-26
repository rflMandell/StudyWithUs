import fs from 'fs';
import os from 'os';
import path from 'path';

interface ManifestElement {
  $?: Record<string, string>;
  property?: ManifestElement[];
  'intent-filter'?: Array<{ action?: ManifestElement[] }>;
  'meta-data'?: ManifestElement[];
}

interface AndroidManifestObject {
  manifest: {
    'uses-permission'?: ManifestElement[];
    application?: Array<{
      $?: Record<string, string>;
      service?: ManifestElement[];
      receiver?: ManifestElement[];
    }>;
  };
}

interface StudyWithUsNativePlugin {
  IOS_APP_GROUP: string;
  WIDGET_EXTENSION_NAME: string;
  ANDROID_PERMISSIONS: string[];
  applyIosInfoPlist: (infoPlist?: Record<string, unknown>) => Record<string, unknown>;
  applyIosEntitlements: (
    entitlements?: Record<string, unknown>,
    appGroup?: string,
  ) => Record<string, unknown>;
  applyAndroidManifest: (
    manifest: AndroidManifestObject,
    packageName?: string,
  ) => AndroidManifestObject;
  registerAndroidNativePackage: (
    mainApplicationContents: string,
    packageName?: string,
  ) => string;
  copyIosNativeFiles: (
    projectRoot: string,
    iosProjectRoot: string,
    appName?: string,
  ) => string[];
  copyAndroidNativeFiles: (
    projectRoot: string,
    androidProjectRoot: string,
    packageName?: string,
  ) => string[];
}

const plugin = require('../../plugins/withStudyWithUsNative.js') as StudyWithUsNativePlugin;

const MOBILE_ROOT = path.resolve(__dirname, '..', '..');

const EXPECTED_IOS_BRIDGE_FILES = [
  'StudyWithUsPomodoroAttributes.swift',
  'StudyWithUsNativeModule.swift',
  'StudyWithUsNativeModule.m',
];

const EXPECTED_IOS_WIDGET_FILES = [
  'StudyWithUsPomodoroAttributes.swift',
  'StudyWithUsWidgetsBundle.swift',
  'StudyWithUsStreakWidget.swift',
  'StudyWithUsPomodoroLiveActivity.swift',
  'StudyWithUsWidgets-Info.plist',
  'StudyWithUsWidgets.entitlements',
];

const EXPECTED_ANDROID_KOTLIN_FILES = [
  'StudyWithUsWidgetStore.kt',
  'PomodoroForegroundService.kt',
  'StudyWithUsWidgetProviders.kt',
  'StudyWithUsNativeModule.kt',
  'StudyWithUsNativePackage.kt',
];

const EXPECTED_ANDROID_RES_FILES = [
  path.join('drawable', 'widget_bg_card.xml'),
  path.join('drawable', 'widget_btn_primary.xml'),
  path.join('drawable', 'widget_btn_secondary.xml'),
  path.join('layout', 'widget_studywithus_compact.xml'),
  path.join('layout', 'widget_studywithus_medium.xml'),
  path.join('xml', 'widget_studywithus_compact_info.xml'),
  path.join('xml', 'widget_studywithus_medium_info.xml'),
];

describe('withStudyWithUsNative config plugin', () => {
  it('exports expected constants', () => {
    expect(plugin.IOS_APP_GROUP).toBe('group.com.studywithus.app');
    expect(plugin.WIDGET_EXTENSION_NAME).toBe('StudyWithUsWidgets');
    expect(plugin.ANDROID_PERMISSIONS).toEqual([
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.WAKE_LOCK',
    ]);
  });

  describe('applyIosInfoPlist', () => {
    it('enables Live Activities keys and preserves unrelated entries', () => {
      const result = plugin.applyIosInfoPlist({
        CFBundleDisplayName: 'StudyWithUs',
        UIRequiresFullScreen: false,
      });

      expect(result.NSSupportsLiveActivities).toBe(true);
      expect(result.NSSupportsLiveActivitiesFrequentUpdates).toBe(true);
      expect(result.CFBundleDisplayName).toBe('StudyWithUs');
      expect(result.UIRequiresFullScreen).toBe(false);
    });
  });

  describe('applyIosEntitlements', () => {
    it('adds the app group while preserving existing groups and remaining idempotent', () => {
      const initial = {
        'com.apple.security.application-groups': ['group.com.existing.shared'],
        'aps-environment': 'development',
      };

      const once = plugin.applyIosEntitlements(initial);
      expect(once['com.apple.security.application-groups']).toEqual([
        'group.com.existing.shared',
        'group.com.studywithus.app',
      ]);
      expect(once['aps-environment']).toBe('development');

      const twice = plugin.applyIosEntitlements(once);
      expect(twice['com.apple.security.application-groups']).toEqual([
        'group.com.existing.shared',
        'group.com.studywithus.app',
      ]);
    });
  });

  describe('applyAndroidManifest', () => {
    it('adds permissions, foreground service, and widget receivers idempotently', () => {
      const manifest: AndroidManifestObject = {
        manifest: {
          'uses-permission': [
            { $: { 'android:name': 'android.permission.INTERNET' } },
          ],
          application: [
            {
              $: { 'android:name': '.MainApplication' },
            },
          ],
        },
      };

      plugin.applyAndroidManifest(manifest, 'com.studywithus.app');
      plugin.applyAndroidManifest(manifest, 'com.studywithus.app');

      const permissions = (manifest.manifest['uses-permission'] ?? [])
        .map((entry) => entry.$?.['android:name'])
        .filter((name): name is string => Boolean(name));

      expect(permissions).toContain('android.permission.INTERNET');
      for (const perm of plugin.ANDROID_PERMISSIONS) {
        expect(permissions.filter((p) => p === perm)).toHaveLength(1);
      }

      const app = manifest.manifest.application?.[0];
      expect(app).toBeDefined();

      const services = app?.service ?? [];
      const pomodoroServices = services.filter(
        (s) => s.$?.['android:name'] === '.nativebridge.PomodoroForegroundService',
      );
      expect(pomodoroServices).toHaveLength(1);
      expect(pomodoroServices[0].$?.['android:foregroundServiceType']).toBe('specialUse');
      expect(pomodoroServices[0].$?.['android:exported']).toBe('false');
      expect(pomodoroServices[0].property).toEqual([
        {
          $: {
            'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
            'android:value': 'pomodoro_study_timer',
          },
        },
      ]);

      const receivers = app?.receiver ?? [];
      const expectedReceivers = [
        {
          name: '.nativebridge.StudyWithUsCompactWidgetProvider',
          resource: '@xml/widget_studywithus_compact_info',
        },
        {
          name: '.nativebridge.StudyWithUsMediumWidgetProvider',
          resource: '@xml/widget_studywithus_medium_info',
        },
      ];

      for (const expected of expectedReceivers) {
        const matches = receivers.filter(
          (r) => r.$?.['android:name'] === expected.name,
        );
        expect(matches).toHaveLength(1);
        expect(matches[0].$?.['android:exported']).toBe('true');

        const actions =
          matches[0]['intent-filter']?.flatMap((filter) =>
            (filter.action ?? []).map((a) => a.$?.['android:name']),
          ) ?? [];
        expect(actions).toContain('android.appwidget.action.APPWIDGET_UPDATE');

        const meta = matches[0]['meta-data']?.find(
          (m) => m.$?.['android:name'] === 'android.appwidget.provider',
        );
        expect(meta?.$?.['android:resource']).toBe(expected.resource);
      }
    });
  });

  describe('registerAndroidNativePackage', () => {
    it('inserts import and add(StudyWithUsNativePackage()) once into MainApplication.kt', () => {
      const sampleMainApplication = `package com.studywithus.app

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactPackage

class MainApplication : Application(), ReactApplication {
  override val reactNativeHost = object : DefaultReactNativeHost(this) {
    override fun getPackages(): List<ReactPackage> =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here
        }
  }
}
`;

      const packageName = 'com.studywithus.custom';
      const once = plugin.registerAndroidNativePackage(
        sampleMainApplication,
        packageName,
      );
      const twice = plugin.registerAndroidNativePackage(once, packageName);

      expect(once).toContain(
        'import com.studywithus.custom.nativebridge.StudyWithUsNativePackage',
      );
      expect(once).toContain('add(StudyWithUsNativePackage())');
      expect(twice).toBe(once);
      expect(
        once.match(/import com\.studywithus\.custom\.nativebridge\.StudyWithUsNativePackage/g),
      ).toHaveLength(1);
      expect(once.match(/add\(StudyWithUsNativePackage\(\)\)/g)).toHaveLength(1);
    });
  });

  describe('copyIosNativeFiles', () => {
    it('copies all bridge, widget extension, and privacy manifest files with expected app group and deep links', () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swu-ios-plugin-'));
      try {
        const copied = plugin.copyIosNativeFiles(MOBILE_ROOT, tempDir, 'StudyWithUs');
        expect(copied.length).toBe(
          EXPECTED_IOS_BRIDGE_FILES.length + EXPECTED_IOS_WIDGET_FILES.length + 2,
        );

        const appDir = path.join(tempDir, 'StudyWithUs');
        const bridgeDir = path.join(appDir, 'StudyWithUsNative');
        const widgetDir = path.join(tempDir, 'StudyWithUsWidgets');

        const allContents: string[] = [];
        for (const fileName of EXPECTED_IOS_BRIDGE_FILES) {
          const fullPath = path.join(bridgeDir, fileName);
          expect(fs.existsSync(fullPath)).toBe(true);
          allContents.push(fs.readFileSync(fullPath, 'utf8'));
        }
        for (const fileName of EXPECTED_IOS_WIDGET_FILES) {
          const fullPath = path.join(widgetDir, fileName);
          expect(fs.existsSync(fullPath)).toBe(true);
          allContents.push(fs.readFileSync(fullPath, 'utf8'));
        }

        const appPrivacyPath = path.join(appDir, 'PrivacyInfo.xcprivacy');
        const widgetPrivacyPath = path.join(widgetDir, 'PrivacyInfo.xcprivacy');
        expect(fs.existsSync(appPrivacyPath)).toBe(true);
        expect(fs.existsSync(widgetPrivacyPath)).toBe(true);

        const appPrivacyContent = fs.readFileSync(appPrivacyPath, 'utf8');
        const widgetPrivacyContent = fs.readFileSync(widgetPrivacyPath, 'utf8');
        expect(appPrivacyContent).toContain('NSPrivacyTracking');
        expect(appPrivacyContent).toContain('1C8F.1');
        expect(widgetPrivacyContent).toContain('NSPrivacyTracking');
        expect(widgetPrivacyContent).toContain('1C8F.1');

        const combined = allContents.join('\n');
        expect(combined).toContain('group.com.studywithus.app');
        expect(combined).toContain('studywithus://pomodoro');
        expect(combined).toContain('studywithus://checkin');
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    });
  });

  describe('copyAndroidNativeFiles', () => {
    it('copies all Kotlin and res XML files and replaces __PACKAGE_NAME__', () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swu-android-plugin-'));
      const packageName = 'com.studywithus.testapp';
      try {
        const copied = plugin.copyAndroidNativeFiles(MOBILE_ROOT, tempDir, packageName);
        expect(copied.length).toBe(
          EXPECTED_ANDROID_KOTLIN_FILES.length + EXPECTED_ANDROID_RES_FILES.length,
        );

        const kotlinDir = path.join(
          tempDir,
          'app',
          'src',
          'main',
          'java',
          'com',
          'studywithus',
          'testapp',
          'nativebridge',
        );
        const resDir = path.join(tempDir, 'app', 'src', 'main', 'res');

        const kotlinContents: string[] = [];
        for (const fileName of EXPECTED_ANDROID_KOTLIN_FILES) {
          const fullPath = path.join(kotlinDir, fileName);
          expect(fs.existsSync(fullPath)).toBe(true);
          const content = fs.readFileSync(fullPath, 'utf8');
          expect(content).not.toContain('__PACKAGE_NAME__');
          expect(content).toContain(`package ${packageName}.nativebridge`);
          kotlinContents.push(content);
        }

        for (const relativePath of EXPECTED_ANDROID_RES_FILES) {
          const fullPath = path.join(resDir, relativePath);
          expect(fs.existsSync(fullPath)).toBe(true);
        }

        const combinedKotlin = kotlinContents.join('\n');
        expect(combinedKotlin).toContain('studywithus_widget_prefs');
        expect(combinedKotlin).toContain('studywithus://pomodoro');
        expect(combinedKotlin).toContain('studywithus://checkin');
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    });
  });
});
