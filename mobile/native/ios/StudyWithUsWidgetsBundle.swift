import SwiftUI
import WidgetKit

@main
struct StudyWithUsWidgetsBundle: WidgetBundle {
    var body: some Widget {
        StudyWithUsStreakWidget()
        if #available(iOS 16.1, *) {
            StudyWithUsPomodoroLiveActivity()
        }
    }
}
