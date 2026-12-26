import ActivityKit
import Foundation

@available(iOS 16.1, *)
public struct StudyWithUsPomodoroAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable, Sendable {
        public let startedAtMs: Double
        public let endAtMs: Double
        public let totalSeconds: Int
        public let isPaused: Bool
        public let pausedRemainingSeconds: Int
        public let phase: String
        public let subject: String
        public let communityName: String

        public init(
            startedAtMs: Double,
            endAtMs: Double,
            totalSeconds: Int,
            isPaused: Bool,
            pausedRemainingSeconds: Int,
            phase: String,
            subject: String,
            communityName: String
        ) {
            self.startedAtMs = startedAtMs
            self.endAtMs = endAtMs
            self.totalSeconds = totalSeconds
            self.isPaused = isPaused
            self.pausedRemainingSeconds = pausedRemainingSeconds
            self.phase = phase
            self.subject = subject
            self.communityName = communityName
        }

        public var startDate: Date {
            Date(timeIntervalSince1970: startedAtMs / 1000.0)
        }

        public var endDate: Date {
            Date(timeIntervalSince1970: endAtMs / 1000.0)
        }

        public var progress: Double {
            let safeTotal = max(totalSeconds, 1)
            if isPaused {
                let elapsed = max(0, safeTotal - max(0, pausedRemainingSeconds))
                return min(1.0, max(0.0, Double(elapsed) / Double(safeTotal)))
            }
            let remaining = max(0.0, endDate.timeIntervalSinceNow)
            let elapsed = max(0.0, Double(safeTotal) - remaining)
            return min(1.0, max(0.0, elapsed / Double(safeTotal)))
        }

        public var formattedPausedRemaining: String {
            Self.formatSeconds(pausedRemainingSeconds)
        }

        public static func formatSeconds(_ rawSeconds: Int) -> String {
            let clamped = max(0, rawSeconds)
            let minutes = clamped / 60
            let seconds = clamped % 60
            return String(format: "%02d:%02d", minutes, seconds)
        }
    }

    public let phase: String
    public let subject: String
    public let communityName: String

    public init(phase: String, subject: String, communityName: String) {
        self.phase = phase
        self.subject = subject
        self.communityName = communityName
    }
}
