import SwiftUI
import WidgetKit
import os

struct StudyWithUsWidgetSnapshot: Decodable, Sendable {
    struct ActivePomodoro: Decodable, Sendable {
        let phase: String?
        let subject: String?
        let communityName: String?
        let endAtMs: Double?
        let isPaused: Bool?
        let pausedRemainingSeconds: Int?
    }

    struct DeepLinks: Decodable, Sendable {
        let pomodoro: String?
        let checkin: String?
        let home: String?
    }

    let version: Int
    let updatedAt: String
    let userName: String
    let currentStreak: Int
    let longestStreak: Int
    let dailyGoalCompleted: Bool
    let todayStudyMinutes: Int
    let dailyGoalMinutes: Int
    let activePomodoro: ActivePomodoro?
    let deepLinks: DeepLinks?

    var progress: Double {
        let safeGoal = max(dailyGoalMinutes, 1)
        return min(1.0, max(0.0, Double(max(0, todayStudyMinutes)) / Double(safeGoal)))
    }

    var pomodoroURL: URL {
        URL(string: deepLinks?.pomodoro ?? "studywithus://pomodoro")
            ?? URL(string: "studywithus://pomodoro")!
    }

    var checkinURL: URL {
        URL(string: deepLinks?.checkin ?? "studywithus://checkin")
            ?? URL(string: "studywithus://checkin")!
    }

    static let placeholder = StudyWithUsWidgetSnapshot(
        version: 1,
        updatedAt: "",
        userName: "Estudante",
        currentStreak: 5,
        longestStreak: 12,
        dailyGoalCompleted: false,
        todayStudyMinutes: 15,
        dailyGoalMinutes: 30,
        activePomodoro: nil,
        deepLinks: DeepLinks(
            pomodoro: "studywithus://pomodoro",
            checkin: "studywithus://checkin",
            home: "studywithus://"
        )
    )
}

struct StudyWithUsStreakEntry: TimelineEntry {
    let date: Date
    let snapshot: StudyWithUsWidgetSnapshot
}

struct StudyWithUsStreakTimelineProvider: TimelineProvider {
    private enum Constants {
        static let appGroup = "group.com.studywithus.app"
        static let snapshotKey = "swu_widget_snapshot_v1"
        static let refreshMinutes = 15
        static let logger = Logger(subsystem: "com.studywithus.app", category: "StudyWithUsStreakWidget")
    }

    func placeholder(in context: Context) -> StudyWithUsStreakEntry {
        StudyWithUsStreakEntry(date: .now, snapshot: .placeholder)
    }

    func getSnapshot(in context: Context, completion: @escaping (StudyWithUsStreakEntry) -> Void) {
        let snapshot = context.isPreview ? .placeholder : loadSnapshot()
        completion(StudyWithUsStreakEntry(date: .now, snapshot: snapshot))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<StudyWithUsStreakEntry>) -> Void) {
        let now = Date.now
        let entry = StudyWithUsStreakEntry(date: now, snapshot: loadSnapshot())
        let nextRefresh = Calendar.current.date(byAdding: .minute, value: Constants.refreshMinutes, to: now)
            ?? now.addingTimeInterval(Double(Constants.refreshMinutes) * 60.0)
        completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
    }

    private func loadSnapshot() -> StudyWithUsWidgetSnapshot {
        guard let defaults = UserDefaults(suiteName: Constants.appGroup),
              let rawJSON = defaults.string(forKey: Constants.snapshotKey),
              let data = rawJSON.data(using: .utf8)
        else {
            Constants.logger.debug("No widget snapshot found in App Group storage; using default")
            return .placeholder
        }

        do {
            return try JSONDecoder().decode(StudyWithUsWidgetSnapshot.self, from: data)
        } catch {
            Constants.logger.error("Failed to decode widget snapshot: \(error.localizedDescription, privacy: .public)")
            return .placeholder
        }
    }
}

private enum BrandPalette {
    static let primaryPurple = Color(red: 124 / 255, green: 58 / 255, blue: 237 / 255)   // #7C3AED
    static let darkViolet = Color(red: 91 / 255, green: 33 / 255, blue: 182 / 255)       // #5B21B6
    static let softLilac = Color(red: 237 / 255, green: 233 / 255, blue: 254 / 255)      // #EDE9FE
    static let darkBackground = Color(red: 24 / 255, green: 18 / 255, blue: 43 / 255)    // #18122B
    static let accentFlame = Color(red: 245 / 255, green: 158 / 255, blue: 11 / 255)     // #F59E0B
    static let success = Color(red: 16 / 255, green: 185 / 255, blue: 129 / 255)         // #10B981
}

private extension View {
    @ViewBuilder
    func studyWithUsWidgetBackground() -> some View {
        let gradient = LinearGradient(
            colors: [BrandPalette.darkBackground, BrandPalette.darkViolet.opacity(0.92)],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )

        if #available(iOS 17.0, *) {
            containerBackground(for: .widget) {
                gradient
            }
        } else {
            background(gradient)
        }
    }
}

struct StudyWithUsStreakEntryView: View {
    @Environment(\.widgetFamily) private var family
    let entry: StudyWithUsStreakEntry

    var body: some View {
        switch family {
        case .systemMedium:
            mediumView
        default:
            compactView
        }
    }

    private var compactView: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                Image(systemName: "flame.fill")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(BrandPalette.accentFlame)
                Text("StudyWithUs")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(BrandPalette.softLilac.opacity(0.85))
                    .lineLimit(1)
            }

            Spacer(minLength: 0)

            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text("\(entry.snapshot.currentStreak)")
                    .font(.system(size: 34, weight: .bold, design: .rounded))
                    .foregroundStyle(.white)
                    .minimumScaleFactor(0.7)
                    .lineLimit(1)
                Text(entry.snapshot.currentStreak == 1 ? "dia" : "dias")
                    .font(.caption.weight(.medium))
                    .foregroundStyle(BrandPalette.softLilac.opacity(0.9))
            }

            statusPill
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(14)
        .studyWithUsWidgetBackground()
        .widgetURL(entry.snapshot.pomodoroURL)
    }

    private var mediumView: some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 5) {
                    Image(systemName: "flame.fill")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(BrandPalette.accentFlame)
                    Text("Ofensiva")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(BrandPalette.softLilac.opacity(0.85))
                }

                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text("\(entry.snapshot.currentStreak)")
                        .font(.system(size: 32, weight: .bold, design: .rounded))
                        .foregroundStyle(.white)
                        .minimumScaleFactor(0.75)
                    Text(entry.snapshot.currentStreak == 1 ? "dia" : "dias")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(BrandPalette.softLilac.opacity(0.85))
                }

                Text("Recorde: \(entry.snapshot.longestStreak)d")
                    .font(.caption2)
                    .foregroundStyle(BrandPalette.softLilac.opacity(0.75))

                Spacer(minLength: 0)
                statusPill
            }
            .frame(maxWidth: 112, alignment: .leading)

            VStack(alignment: .leading, spacing: 8) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Olá, \(entry.snapshot.userName)")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.white)
                        .lineLimit(1)

                    Text("\(entry.snapshot.todayStudyMinutes) / \(entry.snapshot.dailyGoalMinutes) min hoje")
                        .font(.caption2.weight(.medium))
                        .foregroundStyle(BrandPalette.softLilac.opacity(0.9))

                    GeometryReader { proxy in
                        ZStack(alignment: .leading) {
                            Capsule()
                                .fill(BrandPalette.softLilac.opacity(0.22))
                            Capsule()
                                .fill(entry.snapshot.dailyGoalCompleted ? BrandPalette.success : BrandPalette.primaryPurple)
                                .frame(width: max(6, proxy.size.width * entry.snapshot.progress))
                        }
                    }
                    .frame(height: 8)
                }

                Spacer(minLength: 0)

                HStack(spacing: 8) {
                    Link(destination: entry.snapshot.pomodoroURL) {
                        HStack(spacing: 4) {
                            Image(systemName: "timer")
                                .font(.caption2.weight(.bold))
                            Text("Pomodoro")
                                .font(.caption2.weight(.semibold))
                                .lineLimit(1)
                        }
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 7)
                        .background(BrandPalette.primaryPurple, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    }

                    Link(destination: entry.snapshot.checkinURL) {
                        HStack(spacing: 4) {
                            Image(systemName: "checkmark.circle.fill")
                                .font(.caption2.weight(.bold))
                            Text("Check-in")
                                .font(.caption2.weight(.semibold))
                                .lineLimit(1)
                        }
                        .foregroundStyle(BrandPalette.darkBackground)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 7)
                        .background(BrandPalette.softLilac, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .padding(14)
        .studyWithUsWidgetBackground()
    }

    private var statusPill: some View {
        let completed = entry.snapshot.dailyGoalCompleted
        return HStack(spacing: 4) {
            Circle()
                .fill(completed ? BrandPalette.success : BrandPalette.accentFlame)
                .frame(width: 6, height: 6)
            Text(completed ? "Meta feita" : "\(entry.snapshot.todayStudyMinutes)/\(entry.snapshot.dailyGoalMinutes) min")
                .font(.caption2.weight(.semibold))
                .foregroundStyle(.white)
                .lineLimit(1)
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
        .background(
            (completed ? BrandPalette.success : BrandPalette.primaryPurple).opacity(0.28),
            in: Capsule()
        )
    }
}

struct StudyWithUsStreakWidget: Widget {
    let kind: String = "StudyWithUsStreakWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: StudyWithUsStreakTimelineProvider()) { entry in
            StudyWithUsStreakEntryView(entry: entry)
        }
        .configurationDisplayName("Ofensiva StudyWithUs")
        .description("Acompanhe sua ofensiva diária e acesse o Pomodoro ou check-in rapidamente.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
