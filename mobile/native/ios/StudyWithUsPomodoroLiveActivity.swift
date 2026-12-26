import ActivityKit
import SwiftUI
import WidgetKit

@available(iOS 16.1, *)
struct StudyWithUsPomodoroLiveActivity: Widget {
    private enum Palette {
        static let primaryPurple = Color(red: 124 / 255, green: 58 / 255, blue: 237 / 255)   // #7C3AED
        static let softLilac = Color(red: 237 / 255, green: 233 / 255, blue: 254 / 255)      // #EDE9FE
        static let darkBackground = Color(red: 24 / 255, green: 18 / 255, blue: 43 / 255)    // #18122B
        static let accentFlame = Color(red: 245 / 255, green: 158 / 255, blue: 11 / 255)     // #F59E0B
        static let success = Color(red: 16 / 255, green: 185 / 255, blue: 129 / 255)         // #10B981
    }

    private let pomodoroURL = URL(string: "studywithus://pomodoro")!

    var body: some WidgetConfiguration {
        ActivityConfiguration(for: StudyWithUsPomodoroAttributes.self) { context in
            lockScreenView(for: context)
                .activityBackgroundTint(Palette.darkBackground)
                .activitySystemActionForegroundColor(Palette.softLilac)
                .widgetURL(pomodoroURL)
        } dynamicIsland: { context in
            let state = context.state
            let accent = phaseColor(for: state)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    HStack(spacing: 6) {
                        Image(systemName: phaseIcon(for: state))
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(accent)
                        Text(phaseLabel(for: state))
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(Palette.softLilac)
                            .lineLimit(1)
                    }
                    .padding(.leading, 4)
                }

                DynamicIslandExpandedRegion(.trailing) {
                    timerText(for: state)
                        .font(.system(.title3, design: .rounded).weight(.bold))
                        .monospacedDigit()
                        .foregroundStyle(.white)
                        .padding(.trailing, 4)
                }

                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text(state.subject)
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.white)
                                .lineLimit(1)
                            Spacer()
                            Text(state.communityName)
                                .font(.caption2)
                                .foregroundStyle(Palette.softLilac.opacity(0.75))
                                .lineLimit(1)
                        }
                        progressBar(for: state, accent: accent)
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                Image(systemName: phaseIcon(for: state))
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(accent)
            } compactTrailing: {
                timerText(for: state)
                    .font(.caption2.weight(.bold))
                    .monospacedDigit()
                    .foregroundStyle(.white)
                    .frame(minWidth: 40, alignment: .trailing)
            } minimal: {
                Image(systemName: phaseIcon(for: state))
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(accent)
            }
            .widgetURL(pomodoroURL)
            .keylineTint(accent)
        }
    }

    private func lockScreenView(
        for context: ActivityViewContext<StudyWithUsPomodoroAttributes>
    ) -> some View {
        let state = context.state
        let accent = phaseColor(for: state)

        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                ZStack {
                    Circle()
                        .fill(accent.opacity(0.2))
                        .frame(width: 34, height: 34)
                    Image(systemName: phaseIcon(for: state))
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(accent)
                }

                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 6) {
                        Text(phaseLabel(for: state))
                            .font(.caption.weight(.bold))
                            .foregroundStyle(accent)
                        Text("•")
                            .font(.caption2)
                            .foregroundStyle(Palette.softLilac.opacity(0.5))
                        Text(state.communityName)
                            .font(.caption2.weight(.medium))
                            .foregroundStyle(Palette.softLilac.opacity(0.8))
                            .lineLimit(1)
                    }

                    Text(state.subject)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                }

                Spacer(minLength: 8)

                timerText(for: state)
                    .font(.system(size: 24, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(.white)
            }

            progressBar(for: state, accent: accent)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
    }

    @ViewBuilder
    private func timerText(for state: StudyWithUsPomodoroAttributes.ContentState) -> some View {
        if !state.isPaused && state.endDate > state.startDate {
            Text(timerInterval: state.startDate...state.endDate, countsDown: true)
        } else {
            Text(state.formattedPausedRemaining)
        }
    }

    private func progressBar(
        for state: StudyWithUsPomodoroAttributes.ContentState,
        accent: Color
    ) -> some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Capsule()
                    .fill(Palette.softLilac.opacity(0.2))
                Capsule()
                    .fill(accent)
                    .frame(width: max(6, proxy.size.width * state.progress))
            }
        }
        .frame(height: 6)
    }

    private func phaseLabel(for state: StudyWithUsPomodoroAttributes.ContentState) -> String {
        if state.isPaused {
            return "Pausado"
        }
        return state.phase.lowercased().contains("break") ? "Pausa" : "Foco"
    }

    private func phaseIcon(for state: StudyWithUsPomodoroAttributes.ContentState) -> String {
        if state.isPaused {
            return "pause.fill"
        }
        return state.phase.lowercased().contains("break") ? "cup.and.saucer.fill" : "flame.fill"
    }

    private func phaseColor(for state: StudyWithUsPomodoroAttributes.ContentState) -> Color {
        if state.isPaused {
            return Palette.accentFlame
        }
        return state.phase.lowercased().contains("break") ? Palette.success : Palette.primaryPurple
    }
}
