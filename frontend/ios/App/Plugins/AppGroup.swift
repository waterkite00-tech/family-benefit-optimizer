import Foundation

/// 앱과 위젯이 함께 쓰는 저장소(App Group). Apple Developer 에서 같은 ID 로 App Group 을 만들어야 한다.
enum AppGroup {
    static let id = "group.com.familybenefit.optimizer"
    static let widgetDataKey = "widget.compact"
    static let pendingDoneKey = "widget.pendingDone"
    static var defaults: UserDefaults? { UserDefaults(suiteName: id) }
}
