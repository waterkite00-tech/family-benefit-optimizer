import AppIntents
import SwiftUI
import WidgetKit

// MARK: - 공유 데이터(앱이 App Group 에 저장한 JSON)

enum Shared {
    static let group = "group.com.familybenefit.optimizer"
    static let dataKey = "widget.compact"
    static let pendingKey = "widget.pendingDone"
    static var defaults: UserDefaults? { UserDefaults(suiteName: group) }
}

struct SchedTask: Codable, Hashable {
    let key: String
    let title: String
    let date: String
    let due: String?
    let important: Bool
}
struct Deadline: Codable { let label: String; let date: String; let policy: String }
struct Payment: Codable { let title: String; let date: String; let amount_text: String }
struct BenefitSum: Codable { let npv_text: String; let region: String?; let stale: Bool }
struct Compact: Codable {
    let birth_date: String
    let stage: String
    let born: Bool
    let schedule: [SchedTask]
    let stage_label: String
    let mother_flags: [String]
    let done: Int
    let total: Int
    let move_deadline: Deadline?
    let next_payment: Payment?
    let benefit: BenefitSum?
}

enum Day {
    static let cal: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "Asia/Seoul")!
        return c
    }()
    static let fmt: DateFormatter = {
        let f = DateFormatter()
        f.calendar = cal
        f.timeZone = cal.timeZone
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f
    }()
    static func key(_ d: Date) -> String { fmt.string(from: d) }
    static func days(from a: String, to b: String) -> Int {
        guard let x = fmt.date(from: a), let y = fmt.date(from: b) else { return 0 }
        return cal.dateComponents([.day], from: x, to: y).day ?? 0
    }
    static func short(_ s: String, today: String) -> String {
        let p = s.split(separator: "-")
        guard p.count == 3 else { return s }
        return s.hasPrefix(String(today.prefix(4))) ? "\(p[1]).\(p[2])" : "\(p[0].suffix(2)).\(p[1]).\(p[2])"
    }
}

// MARK: - 항목(날짜별로 다시 계산)

struct Entry: TimelineEntry {
    let date: Date
    let data: Compact?

    var today: String { Day.key(date) }
    var headline: String {
        guard let d = data else { return "출산혜택" }
        if d.born { return "생후 \(Day.days(from: d.birth_date, to: today))일" }
        return "D-\(max(Day.days(from: today, to: d.birth_date), 0))"
    }
    var sub: String {
        guard let d = data else { return "앱을 열어 정보를 입력하세요" }
        if d.born { return "출생 \(d.birth_date.replacingOccurrences(of: "-", with: "."))" }
        if d.stage == "pregnant", let start = Day.fmt.date(from: d.birth_date).flatMap({ Day.cal.date(byAdding: .day, value: -280, to: $0) }) {
            let w = (Day.cal.dateComponents([.day], from: start, to: date).day ?? 0) / 7
            return "임신 \(w)주 · 출산 \(d.birth_date.replacingOccurrences(of: "-", with: "."))"
        }
        return "출산 \(d.birth_date.replacingOccurrences(of: "-", with: "."))"
    }
    /// 오늘 해야 할 일: 기한 지남 → 오늘 해당 → 7일 이내 예정 (위젯에서 완료한 항목 제외)
    var tasks: [(SchedTask, Bool)] {
        guard let d = data else { return [] }
        let done = Set(Shared.defaults?.stringArray(forKey: Shared.pendingKey) ?? [])
        let week = Day.key(Day.cal.date(byAdding: .day, value: 7, to: date) ?? date)
        let open = d.schedule.filter { !done.contains($0.key) }
        let overdue = open.filter { ($0.due ?? "9999") < today }
        let now = open.filter { $0.date <= today && ($0.due ?? "9999") >= today }
        let soon = open.filter { $0.date > today && $0.date <= week }
        return overdue.map { ($0, true) } + now.map { ($0, false) } + soon.map { ($0, false) }
    }
}

struct Provider: TimelineProvider {
    func load() -> Compact? {
        guard let s = Shared.defaults?.string(forKey: Shared.dataKey), let data = s.data(using: .utf8) else { return nil }
        return try? JSONDecoder().decode(Compact.self, from: data)
    }
    func placeholder(in context: Context) -> Entry { Entry(date: .now, data: nil) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(Entry(date: .now, data: load())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        // 앱을 열지 않아도 자정마다 D-day·할 일이 바뀌도록 7일치 항목 생성
        let data = load()
        let start = Day.cal.startOfDay(for: .now)
        var entries = [Entry(date: .now, data: data)]
        for i in 1...7 { if let d = Day.cal.date(byAdding: .day, value: i, to: start) { entries.append(Entry(date: d, data: data)) } }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

// MARK: - 위젯에서 바로 완료(iOS 17 인터랙티브 위젯)

struct CompleteTaskIntent: AppIntent {
    static var title: LocalizedStringResource = "할 일 완료"
    @Parameter(title: "항목") var key: String
    init() {}
    init(key: String) { self.key = key }
    func perform() async throws -> some IntentResult {
        var pending = Shared.defaults?.stringArray(forKey: Shared.pendingKey) ?? []
        if !pending.contains(key) { pending.append(key) }
        Shared.defaults?.set(pending, forKey: Shared.pendingKey)
        return .result()
    }
}

// MARK: - 화면

let pink = Color(red: 0.82, green: 0.22, blue: 0.42)

struct TaskRow: View {
    let task: SchedTask
    let overdue: Bool
    let today: String
    let interactive: Bool
    var body: some View {
        HStack(spacing: 6) {
            if interactive {
                Button(intent: CompleteTaskIntent(key: task.key)) {
                    Image(systemName: "circle").foregroundStyle(overdue ? .red : pink)
                }
                .buttonStyle(.plain)
            } else {
                Image(systemName: overdue ? "exclamationmark.circle" : "circle").foregroundStyle(overdue ? .red : pink)
            }
            Text(task.title).font(.caption).fontWeight(task.important ? .semibold : .regular).foregroundStyle(overdue ? .red : .primary).lineLimit(1)
            Spacer(minLength: 2)
            if let due = task.due { Text(Day.short(due, today: today)).font(.caption2).foregroundStyle(.secondary) }
        }
    }
}

struct FBOWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: Entry

    var body: some View {
        switch family {
        case .accessoryInline:
            Text("\(entry.headline) · \(entry.tasks.first?.0.title ?? "할 일 없음")")
        case .accessoryRectangular:
            VStack(alignment: .leading) {
                Text(entry.headline).font(.headline)
                Text(entry.tasks.first?.0.title ?? "오늘 할 일 없음").font(.caption).lineLimit(2)
            }
        default:
            content
        }
    }

    var count: Int { family == .systemSmall ? 2 : family == .systemMedium ? 3 : 6 }

    var content: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text(entry.headline).font(.system(size: family == .systemSmall ? 24 : 28, weight: .bold)).foregroundStyle(pink)
                if family != .systemSmall, let d = entry.data { Text(d.stage_label).font(.caption).foregroundStyle(.secondary) }
                Spacer()
            }
            Text(entry.sub).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            if let flags = entry.data?.mother_flags, !flags.isEmpty {
                Text(flags.joined(separator: " · ")).font(.caption2).fontWeight(.semibold).foregroundStyle(.red).lineLimit(1)
            }
            Spacer(minLength: 2)
            if entry.data == nil {
                Text("앱에서 출산 예정일을 입력하면 일정이 표시됩니다").font(.caption).foregroundStyle(.secondary)
            } else if entry.tasks.isEmpty {
                Text("오늘 할 일이 없습니다").font(.caption).foregroundStyle(.secondary)
            } else {
                ForEach(Array(entry.tasks.prefix(count).enumerated()), id: \.offset) { _, t in
                    TaskRow(task: t.0, overdue: t.1, today: entry.today, interactive: family != .systemSmall)
                }
            }
            if family == .systemLarge, let d = entry.data {
                Divider().padding(.vertical, 2)
                if let m = d.move_deadline { line("전입 마감", "\(m.label) (\(Day.short(m.date, today: entry.today)))") }
                if let p = d.next_payment { line("다음 지급", "\(Day.short(p.date, today: entry.today)) \(p.title) \(p.amount_text)") }
                if let b = d.benefit { line("최적 시나리오", "\(b.region ?? "") \(b.npv_text)\(b.stale ? " (재계산 필요)" : "")") }
            }
            Spacer(minLength: 0)
            if family != .systemSmall, let d = entry.data {
                Text("완료 \(d.done)/\(d.total)").font(.caption2).foregroundStyle(.secondary)
            }
        }
        .widgetURL(URL(string: "fbo://checklist?view=today"))
    }

    func line(_ k: String, _ v: String) -> some View {
        HStack(spacing: 6) {
            Text(k).font(.caption2).foregroundStyle(.secondary)
            Text(v).font(.caption2).lineLimit(1)
        }
    }
}

struct FBOWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FBOWidget", provider: Provider()) { entry in
            FBOWidgetView(entry: entry).containerBackground(.fill.tertiary, for: .widget)
        }
        .configurationDisplayName("출산혜택")
        .description("D-day, 오늘 할 일, 전입 마감과 다음 지급 예정을 보여줍니다.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryInline])
    }
}

@main
struct FBOWidgetBundle: WidgetBundle {
    var body: some Widget { FBOWidget() }
}
