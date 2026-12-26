import ActivityKit
import Foundation
import WidgetKit
import os

@objc(StudyWithUsNative)
final class StudyWithUsNativeModule: NSObject {
    private enum Constants {
        static let appGroup = "group.com.studywithus.app"
        static let snapshotKey = "swu_widget_snapshot_v1"
        static let logger = Logger(subsystem: "com.studywithus.app", category: "StudyWithUsNative")
    }

    private struct PomodoroPayload {
        let phase: String
        let subject: String
        let communityName: String
        let startedAtMs: Double
        let endAtMs: Double
        let totalSeconds: Int
        let isPaused: Bool
        let pausedRemainingSeconds: Int

        init(dictionary: NSDictionary) {
            self.phase = (dictionary["phase"] as? String) ?? "focus"
            self.subject = (dictionary["subject"] as? String) ?? "Estudo focado"
            self.communityName = (dictionary["communityName"] as? String) ?? "StudyWithUs"
            self.startedAtMs = (dictionary["startedAtMs"] as? NSNumber)?.doubleValue
                ?? Date().timeIntervalSince1970 * 1000.0
            let rawTotal = (dictionary["totalSeconds"] as? NSNumber)?.intValue ?? 1500
            self.totalSeconds = max(1, rawTotal)
            self.endAtMs = (dictionary["endAtMs"] as? NSNumber)?.doubleValue
                ?? (startedAtMs + Double(totalSeconds) * 1000.0)
            self.isPaused = (dictionary["isPaused"] as? NSNumber)?.boolValue ?? false
            self.pausedRemainingSeconds = max(
                0,
                (dictionary["pausedRemainingSeconds"] as? NSNumber)?.intValue ?? totalSeconds
            )
        }
    }

    @objc
    static func requiresMainQueueSetup() -> Bool {
        false
    }

    @objc(startLiveActivity:resolver:rejecter:)
    func startLiveActivity(
        _ payload: NSDictionary,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        guard #available(iOS 16.1, *) else {
            Constants.logger.notice("Live Activities unavailable: requires iOS 16.1+")
            reject("LIVE_ACTIVITY_UNSUPPORTED", "Live Activities require iOS 16.1 or later.", nil)
            return
        }

        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            Constants.logger.notice("Live Activities disabled by user settings")
            reject("LIVE_ACTIVITY_DISABLED", "Live Activities are disabled for StudyWithUs.", nil)
            return
        }

        let parsed = PomodoroPayload(dictionary: payload)
        let attributes = StudyWithUsPomodoroAttributes(
            phase: parsed.phase,
            subject: parsed.subject,
            communityName: parsed.communityName
        )
        let contentState = StudyWithUsPomodoroAttributes.ContentState(
            startedAtMs: parsed.startedAtMs,
            endAtMs: parsed.endAtMs,
            totalSeconds: parsed.totalSeconds,
            isPaused: parsed.isPaused,
            pausedRemainingSeconds: parsed.pausedRemainingSeconds,
            phase: parsed.phase,
            subject: parsed.subject,
            communityName: parsed.communityName
        )

        Task {
            for existing in Activity<StudyWithUsPomodoroAttributes>.activities {
                await endActivity(existing)
            }

            do {
                let activity: Activity<StudyWithUsPomodoroAttributes>
                if #available(iOS 16.2, *) {
                    let staleDate = parsed.isPaused
                        ? nil
                        : Date(timeIntervalSince1970: parsed.endAtMs / 1000.0).addingTimeInterval(60)
                    let content = ActivityContent(state: contentState, staleDate: staleDate)
                    activity = try Activity.request(
                        attributes: attributes,
                        content: content,
                        pushType: nil
                    )
                } else {
                    activity = try Activity.request(
                        attributes: attributes,
                        contentState: contentState,
                        pushType: nil
                    )
                }
                Constants.logger.info("Started Live Activity id=\(activity.id, privacy: .public)")
                resolve(activity.id)
            } catch {
                Constants.logger.error("Failed to start Live Activity: \(error.localizedDescription, privacy: .public)")
                reject("LIVE_ACTIVITY_START_FAILED", error.localizedDescription, error)
            }
        }
    }

    @objc(updateLiveActivity:payload:resolver:rejecter:)
    func updateLiveActivity(
        _ activityId: String,
        payload: NSDictionary,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        guard #available(iOS 16.1, *) else {
            reject("LIVE_ACTIVITY_UNSUPPORTED", "Live Activities require iOS 16.1 or later.", nil)
            return
        }

        let parsed = PomodoroPayload(dictionary: payload)
        let contentState = StudyWithUsPomodoroAttributes.ContentState(
            startedAtMs: parsed.startedAtMs,
            endAtMs: parsed.endAtMs,
            totalSeconds: parsed.totalSeconds,
            isPaused: parsed.isPaused,
            pausedRemainingSeconds: parsed.pausedRemainingSeconds,
            phase: parsed.phase,
            subject: parsed.subject,
            communityName: parsed.communityName
        )

        Task {
            let activities = Activity<StudyWithUsPomodoroAttributes>.activities
            let target = activityId.isEmpty
                ? activities.first
                : activities.first(where: { $0.id == activityId }) ?? activities.first

            guard let activity = target else {
                Constants.logger.debug("No matching Live Activity found for update")
                resolve(false)
                return
            }

            if #available(iOS 16.2, *) {
                let staleDate = parsed.isPaused
                    ? nil
                    : Date(timeIntervalSince1970: parsed.endAtMs / 1000.0).addingTimeInterval(60)
                let content = ActivityContent(state: contentState, staleDate: staleDate)
                await activity.update(content)
            } else {
                await activity.update(using: contentState)
            }
            Constants.logger.info("Updated Live Activity id=\(activity.id, privacy: .public)")
            resolve(true)
        }
    }

    @objc(endLiveActivity:resolver:rejecter:)
    func endLiveActivity(
        _ activityId: String?,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        guard #available(iOS 16.1, *) else {
            resolve(false)
            return
        }

        Task {
            let activities = Activity<StudyWithUsPomodoroAttributes>.activities
            let targets: [Activity<StudyWithUsPomodoroAttributes>]
            if let activityId, !activityId.isEmpty {
                let matching = activities.filter { $0.id == activityId }
                targets = matching.isEmpty ? activities : matching
            } else {
                targets = activities
            }

            for activity in targets {
                await endActivity(activity)
            }
            Constants.logger.info("Ended \(targets.count, privacy: .public) Live Activity instance(s)")
            resolve(true)
        }
    }

    @objc(syncWidgetData:resolver:rejecter:)
    func syncWidgetData(
        _ jsonString: String,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        guard let defaults = UserDefaults(suiteName: Constants.appGroup) else {
            Constants.logger.error("App Group UserDefaults unavailable: \(Constants.appGroup, privacy: .public)")
            reject("WIDGET_APP_GROUP_ERROR", "Unable to access App Group storage.", nil)
            return
        }

        guard !jsonString.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            reject("WIDGET_INVALID_PAYLOAD", "Widget snapshot JSON cannot be empty.", nil)
            return
        }

        defaults.set(jsonString, forKey: Constants.snapshotKey)
        WidgetCenter.shared.reloadAllTimelines()
        Constants.logger.info("Synced widget snapshot and requested timeline reload")
        resolve(true)
    }

    @objc(reloadWidgets:rejecter:)
    func reloadWidgets(
        _ resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        WidgetCenter.shared.reloadAllTimelines()
        Constants.logger.info("Reloaded all widget timelines")
        resolve(true)
    }

    @available(iOS 16.1, *)
    private func endActivity(_ activity: Activity<StudyWithUsPomodoroAttributes>) async {
        if #available(iOS 16.2, *) {
            await activity.end(nil, dismissalPolicy: .immediate)
        } else {
            await activity.end(using: nil, dismissalPolicy: .immediate)
        }
    }
}
