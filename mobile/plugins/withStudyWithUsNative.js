'use strict';

const fs = require('fs');
const path = require('path');
const {
  withInfoPlist,
  withEntitlementsPlist,
  withAndroidManifest,
  withMainApplication,
  withDangerousMod,
  withPlugins,
} = require('@expo/config-plugins');

const IOS_APP_GROUP = 'group.com.studywithus.app';
const WIDGET_EXTENSION_NAME = 'StudyWithUsWidgets';
const ANDROID_PERMISSIONS = [
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.WAKE_LOCK',
];

const IOS_BRIDGE_FILES = [
  'StudyWithUsPomodoroAttributes.swift',
  'StudyWithUsNativeModule.swift',
  'StudyWithUsNativeModule.m',
];

const IOS_WIDGET_FILES = [
  'StudyWithUsPomodoroAttributes.swift',
  'StudyWithUsWidgetsBundle.swift',
  'StudyWithUsStreakWidget.swift',
  'StudyWithUsPomodoroLiveActivity.swift',
  'StudyWithUsWidgets-Info.plist',
  'StudyWithUsWidgets.entitlements',
];

const ANDROID_KOTLIN_FILES = [
  'StudyWithUsWidgetStore.kt',
  'PomodoroForegroundService.kt',
  'StudyWithUsWidgetProviders.kt',
  'StudyWithUsNativeModule.kt',
  'StudyWithUsNativePackage.kt',
];

const ANDROID_WIDGET_RECEIVERS = [
  {
    name: '.nativebridge.StudyWithUsCompactWidgetProvider',
    resource: '@xml/widget_studywithus_compact_info',
    label: 'StudyWithUs Ofensiva',
  },
  {
    name: '.nativebridge.StudyWithUsMediumWidgetProvider',
    resource: '@xml/widget_studywithus_medium_info',
    label: 'StudyWithUs Progresso Diário',
  },
];

function applyIosInfoPlist(infoPlist) {
  const next = infoPlist || {};
  next.NSSupportsLiveActivities = true;
  next.NSSupportsLiveActivitiesFrequentUpdates = true;
  return next;
}

function applyIosEntitlements(entitlements, appGroup = IOS_APP_GROUP) {
  const next = entitlements || {};
  const existing = Array.isArray(next['com.apple.security.application-groups'])
    ? next['com.apple.security.application-groups']
    : [];
  if (!existing.includes(appGroup)) {
    next['com.apple.security.application-groups'] = [...existing, appGroup];
  } else {
    next['com.apple.security.application-groups'] = existing;
  }
  return next;
}

function ensureUsesPermissions(manifestRoot, permissions) {
  if (!Array.isArray(manifestRoot['uses-permission'])) {
    manifestRoot['uses-permission'] = [];
  }
  const existing = new Set(
    manifestRoot['uses-permission']
      .map((entry) => entry && entry.$ && entry.$['android:name'])
      .filter(Boolean)
  );
  for (const permission of permissions) {
    if (!existing.has(permission)) {
      manifestRoot['uses-permission'].push({
        $: { 'android:name': permission },
      });
      existing.add(permission);
    }
  }
}

function applyAndroidManifest(manifest, _packageName = 'com.studywithus.app') {
  if (!manifest || !manifest.manifest) {
    return manifest;
  }

  const root = manifest.manifest;
  ensureUsesPermissions(root, ANDROID_PERMISSIONS);

  if (!Array.isArray(root.application) || root.application.length === 0) {
    root.application = [{ $: { 'android:name': '.MainApplication' } }];
  }
  const application = root.application[0];

  if (!Array.isArray(application.service)) {
    application.service = [];
  }
  const serviceName = '.nativebridge.PomodoroForegroundService';
  const hasService = application.service.some(
    (entry) => entry && entry.$ && entry.$['android:name'] === serviceName
  );
  if (!hasService) {
    application.service.push({
      $: {
        'android:name': serviceName,
        'android:exported': 'false',
        'android:foregroundServiceType': 'specialUse',
      },
      property: [
        {
          $: {
            'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
            'android:value': 'pomodoro_study_timer',
          },
        },
      ],
    });
  }

  if (!Array.isArray(application.receiver)) {
    application.receiver = [];
  }
  for (const receiver of ANDROID_WIDGET_RECEIVERS) {
    const hasReceiver = application.receiver.some(
      (entry) => entry && entry.$ && entry.$['android:name'] === receiver.name
    );
    if (!hasReceiver) {
      application.receiver.push({
        $: {
          'android:name': receiver.name,
          'android:exported': 'true',
          'android:label': receiver.label,
        },
        'intent-filter': [
          {
            action: [
              {
                $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' },
              },
            ],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': receiver.resource,
            },
          },
        ],
      });
    }
  }

  return manifest;
}

function registerAndroidNativePackage(
  mainApplicationContents,
  packageName = 'com.studywithus.app'
) {
  let contents = mainApplicationContents;
  const importStatement = `import ${packageName}.nativebridge.StudyWithUsNativePackage`;
  const packageCall = 'add(StudyWithUsNativePackage())';

  if (!contents.includes(importStatement)) {
    const importMatches = [...contents.matchAll(/^import\s+.+$/gm)];
    if (importMatches.length > 0) {
      const lastImport = importMatches[importMatches.length - 1];
      const insertPos = lastImport.index + lastImport[0].length;
      contents =
        contents.slice(0, insertPos) + '\n' + importStatement + contents.slice(insertPos);
    } else {
      const packageMatch = contents.match(/^package\s+.+$/m);
      if (packageMatch) {
        const insertPos = packageMatch.index + packageMatch[0].length;
        contents =
          contents.slice(0, insertPos) + '\n\n' + importStatement + contents.slice(insertPos);
      } else {
        contents = importStatement + '\n' + contents;
      }
    }
  }

  if (!contents.includes('StudyWithUsNativePackage()')) {
    const applyRegex = /(PackageList\(this\)\.packages\.apply\s*\{)([ \t]*\n?)/;
    if (applyRegex.test(contents)) {
      contents = contents.replace(
        applyRegex,
        `$1\n              ${packageCall}\n`
      );
    }
  }

  return contents;
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function copyFileExact(sourcePath, destPath) {
  ensureDir(path.dirname(destPath));
  fs.copyFileSync(sourcePath, destPath);
  return destPath;
}

function copyDirectoryRecursive(sourceDir, destDir, copied) {
  if (!fs.existsSync(sourceDir)) {
    return;
  }
  const entries = fs.readdirSync(sourceDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(sourceDir, entry.name);
    const dstPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryRecursive(srcPath, dstPath, copied);
    } else if (entry.isFile()) {
      copied.push(copyFileExact(srcPath, dstPath));
    }
  }
}

const IOS_APP_PRIVACY_MANIFEST = 'PrivacyInfo.xcprivacy';
const IOS_WIDGET_PRIVACY_MANIFEST = 'StudyWithUsWidgets-PrivacyInfo.xcprivacy';

function copyIosNativeFiles(projectRoot, iosProjectRoot, appName = 'StudyWithUs') {
  const sourceDir = path.join(projectRoot, 'native', 'ios');
  const appDestDir = path.join(iosProjectRoot, appName);
  const bridgeDestDir = path.join(appDestDir, 'StudyWithUsNative');
  const widgetDestDir = path.join(iosProjectRoot, WIDGET_EXTENSION_NAME);
  const copied = [];

  for (const fileName of IOS_BRIDGE_FILES) {
    const src = path.join(sourceDir, fileName);
    if (fs.existsSync(src)) {
      copied.push(copyFileExact(src, path.join(bridgeDestDir, fileName)));
    }
  }

  for (const fileName of IOS_WIDGET_FILES) {
    const src = path.join(sourceDir, fileName);
    if (fs.existsSync(src)) {
      copied.push(copyFileExact(src, path.join(widgetDestDir, fileName)));
    }
  }

  const appPrivacySrc = path.join(sourceDir, IOS_APP_PRIVACY_MANIFEST);
  if (fs.existsSync(appPrivacySrc)) {
    copied.push(copyFileExact(appPrivacySrc, path.join(appDestDir, 'PrivacyInfo.xcprivacy')));
  }

  const widgetPrivacySrc = path.join(sourceDir, IOS_WIDGET_PRIVACY_MANIFEST);
  if (fs.existsSync(widgetPrivacySrc)) {
    copied.push(copyFileExact(widgetPrivacySrc, path.join(widgetDestDir, 'PrivacyInfo.xcprivacy')));
  }

  return copied;
}

function copyAndroidNativeFiles(
  projectRoot,
  androidProjectRoot,
  packageName = 'com.studywithus.app'
) {
  const sourceDir = path.join(projectRoot, 'native', 'android');
  const packagePath = packageName.split('.').join(path.sep);
  const kotlinDestDir = path.join(
    androidProjectRoot,
    'app',
    'src',
    'main',
    'java',
    packagePath,
    'nativebridge'
  );
  const resSourceDir = path.join(sourceDir, 'res');
  const resDestDir = path.join(androidProjectRoot, 'app', 'src', 'main', 'res');
  const copied = [];

  ensureDir(kotlinDestDir);
  for (const fileName of ANDROID_KOTLIN_FILES) {
    const src = path.join(sourceDir, fileName);
    if (fs.existsSync(src)) {
      const template = fs.readFileSync(src, 'utf8');
      const rendered = template.replace(/__PACKAGE_NAME__/g, packageName);
      const dst = path.join(kotlinDestDir, fileName);
      fs.writeFileSync(dst, rendered, 'utf8');
      copied.push(dst);
    }
  }

  copyDirectoryRecursive(resSourceDir, resDestDir, copied);
  return copied;
}

function withStudyWithUsIosInfoPlist(config) {
  return withInfoPlist(config, (modConfig) => {
    modConfig.modResults = applyIosInfoPlist(modConfig.modResults);
    return modConfig;
  });
}

function withStudyWithUsIosEntitlements(config, appGroup) {
  return withEntitlementsPlist(config, (modConfig) => {
    modConfig.modResults = applyIosEntitlements(modConfig.modResults, appGroup);
    return modConfig;
  });
}

function withStudyWithUsIosFiles(config) {
  return withDangerousMod(config, [
    'ios',
    (modConfig) => {
      const appName = modConfig.modRequest.projectName || 'StudyWithUs';
      copyIosNativeFiles(
        modConfig.modRequest.projectRoot,
        modConfig.modRequest.platformProjectRoot,
        appName
      );
      return modConfig;
    },
  ]);
}

function withStudyWithUsAndroidManifest(config, packageName) {
  return withAndroidManifest(config, (modConfig) => {
    modConfig.modResults = applyAndroidManifest(modConfig.modResults, packageName);
    return modConfig;
  });
}

function withStudyWithUsMainApplication(config, packageName) {
  return withMainApplication(config, (modConfig) => {
    if (modConfig.modResults.language === 'kt') {
      modConfig.modResults.contents = registerAndroidNativePackage(
        modConfig.modResults.contents,
        packageName
      );
    }
    return modConfig;
  });
}

function withStudyWithUsAndroidFiles(config, packageName) {
  return withDangerousMod(config, [
    'android',
    (modConfig) => {
      copyAndroidNativeFiles(
        modConfig.modRequest.projectRoot,
        modConfig.modRequest.platformProjectRoot,
        packageName
      );
      return modConfig;
    },
  ]);
}

function withStudyWithUsNative(config, options = {}) {
  const appGroup = options.appGroup || IOS_APP_GROUP;
  const packageName =
    options.androidPackage ||
    (config.android && config.android.package) ||
    'com.studywithus.app';

  return withPlugins(config, [
    withStudyWithUsIosInfoPlist,
    [withStudyWithUsIosEntitlements, appGroup],
    withStudyWithUsIosFiles,
    [withStudyWithUsAndroidManifest, packageName],
    [withStudyWithUsMainApplication, packageName],
    [withStudyWithUsAndroidFiles, packageName],
  ]);
}

withStudyWithUsNative.IOS_APP_GROUP = IOS_APP_GROUP;
withStudyWithUsNative.WIDGET_EXTENSION_NAME = WIDGET_EXTENSION_NAME;
withStudyWithUsNative.ANDROID_PERMISSIONS = ANDROID_PERMISSIONS;
withStudyWithUsNative.applyIosInfoPlist = applyIosInfoPlist;
withStudyWithUsNative.applyIosEntitlements = applyIosEntitlements;
withStudyWithUsNative.applyAndroidManifest = applyAndroidManifest;
withStudyWithUsNative.registerAndroidNativePackage = registerAndroidNativePackage;
withStudyWithUsNative.copyIosNativeFiles = copyIosNativeFiles;
withStudyWithUsNative.copyAndroidNativeFiles = copyAndroidNativeFiles;

module.exports = withStudyWithUsNative;
