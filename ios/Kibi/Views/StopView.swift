import SwiftUI

/// The departures of a stop on a line of time, with space for the wait.
struct StopView: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        let board = model.stop.flatMap { model.boards[$0.id] }, coming = model.stop.flatMap { model.coming($0.id) }
        if let line = model.line {
            Button { model.line = nil } label: {
                HStack { Text("במפה: רק \(line.name.isEmpty ? "הרכבת שבחרתם" : "קו \(line.name)") (\(model.vehicles.count))"); Image(systemName: "xmark") }
                    .rem(1.06, .semibold).padding(.vertical, 6).frame(maxWidth: .infinity, minHeight: 44).background(Color.pick, in: .rect(cornerRadius: 22))
            }.buttonStyle(Squash())
        }
        if board?.failed == true {
            if coming != nil { Text("לא הצלחנו לעדכן. מוצגים הזמנים האחרונים שהתקבלו.").small() } else {
                KibiSays(mood: .stuck, say: model.online ? "נתקענו." : "אין קליטה.", text: model.online ? "זמני התחנה לא זמינים כרגע. מנסים שוב כל חצי דקה." : "אין חיבור לרשת, ולכן אין זמנים. הם יופיעו כשהחיבור יחזור.")
            }
        }
        if let coming {
            if coming.isEmpty { KibiSays(mood: .asleep, say: "שקט פה.", text: "אין יציאות קרובות מהתחנה הזאת.") } else {
                VStack(alignment: .leading, spacing: 0) {
                    Text(clock(model.now)).rem(1.06, .bold).monospacedDigit().foregroundStyle(Color.onBrand).padding(.horizontal, 12).padding(.vertical, 3).background(Color.brand, in: .capsule)
                        .accessibilityLabel("עכשיו \(clock(model.now))").frame(maxWidth: .infinity, alignment: .leading).background { Rectangle().fill(Color.brand).frame(height: 2) }
                    ForEach(Array(coming.enumerated()), id: \.element.id) { i, d in Row(d: d, wait: wait(i, coming), above: above(i, coming), last: i == coming.count - 1) }
                }
                Text("נגיעה בקו מציגה איפה היו האוטובוסים שלו לפני כמה דקות. ☆ מוסיף את הקו למסך הבית." + (coming.contains { $0.estimate != nil } ? " הערכה: לפי המיקום של האוטובוס לפני כמה דקות, ואם עוד לא יצא, לפי האיחור של הקודמים בקו. רוב האוטובוסים מגיעים בטווח הזה, אבל לא כולם." : "")).small().fixedSize(horizontal: false, vertical: true)
            }
        } else if board?.failed != true { Skeleton(rows: 4, height: 62) }
    }
    /// Minutes since the departure before this one. Only what really leaves counts as an end of the wait.
    private func wait(_ i: Int, _ all: [Departure]) -> Int {
        let before = all[..<i].last { !$0.cancelled && !$0.passed }
        return rounded(all[i].time.timeIntervalSince(before?.time ?? model.now) / 60)
    }
    private func above(_ i: Int, _ all: [Departure]) -> Double { spaceFor(i == 0 ? wait(i, all) : min(wait(i, all), minutesUntil(all[i].time, model.now) - minutesUntil(all[i - 1].time, model.now))) }
}

private struct Row: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var size
    @ScaledMetric(relativeTo: .body) private var unit = 16.0
    let d: Departure, wait: Int, above: Double, last: Bool

    var body: some View {
        let gone = d.cancelled || d.passed, k = kind(d.mode), on = model.line != nil && model.line?.ref == d.lineRef
        // With very large text the time goes into the card, because both do not fit beside each other.
        let wide = !size.isAccessibilitySize, column = wide ? unit * 2.75 : 0, dots = 24.0
        VStack(alignment: .leading, spacing: 8) {
            if wait >= 20, !gone { Text("\(duration(wait)) בלי יציאות").small().padding(.leading, column + dots) }
            HStack(spacing: 0) {
                if wide { time(gone).frame(width: column, alignment: .leading) }
                Dot(d: d, color: gone ? .rule : k.text).frame(width: dots)
                card(on)
            }
        }
        .padding(.top, 8 + above * 16)
        .background(alignment: .leading) { Rectangle().fill(Color.rule).frame(width: 3).padding(.leading, column + dots / 2 - 1.5).padding(.bottom, last ? 32 : 0) }
        .accessibilityElement(children: .contain).accessibilityIdentifier("departure")
    }
    private func time(_ gone: Bool) -> some View { Text(clock(d.time)).rem(0.95).monospacedDigit().strikethrough(gone).foregroundStyle(Color.soft).lineLimit(1).fixedSize() }

    private func card(_ on: Bool) -> some View {
        HStack(spacing: 0) {
            Button { if let ref = d.lineRef { model.line = .init(ref: ref, name: d.line) } } label: {
                Beside(spacing: 10) {
                    Badge(mode: d.mode, line: d.line)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(d.headsign).rem(1.06, .semibold)
                        (Text(d.agency.isEmpty || d.estimate != nil ? "" : "\(d.agency) · ") + Text(d.source).foregroundStyle(d.realTime ? Color.liveText : .soft)).small()
                    }.multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                    HStack {
                        if size.isAccessibilitySize { time(d.cancelled || d.passed) }
                        if d.cancelled { Text("בוטל").rem(1.2, .bold).foregroundStyle(Color.offText) } else if d.passed { Text("עבר").rem(1.2, .bold) } else { Cube(departure: d) }
                    }
                }
                .padding(.leading, 12).padding(.vertical, 8).frame(maxWidth: .infinity, minHeight: 58, alignment: .leading)
            }
            .buttonStyle(Squash()).disabled(d.lineRef == nil).accessibilityElement(children: .combine).accessibilityAddTraits(on ? .isSelected : []).accessibilityIdentifier("line")
            let star = model.isSaved(d)
            Button { model.toggle(d) } label: { Image(systemName: star ? "star.fill" : "star").contentTransition(.symbolEffect(.replace)).rem(1.2).foregroundStyle(Color.warnText).frame(width: 46).frame(minHeight: 44) }
                .buttonStyle(Squash()).accessibilityLabel("מועדפים: \(d.line.isEmpty ? "" : "קו \(d.line) ")לכיוון \(d.headsign)").accessibilityAddTraits(star ? .isSelected : []).sensoryFeedback(.success, trigger: star) { !$0 && $1 }
                .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        }
        .card(18, on ? .pick : .card).overlay { if on { RoundedRectangle(cornerRadius: 18).strokeBorder(Color.warnText, lineWidth: 2) } }
    }
}

/// Full is real time, half full is an estimate, a ring is the timetable.
private struct Dot: View {
    let d: Departure, color: Color
    var body: some View {
        ZStack {
            Circle().fill(Color.page).frame(width: 22, height: 22)
            Circle().fill(Color.page).overlay { if d.realTime { color } else if d.estimate != nil { VStack(spacing: 0) { Color.clear; color } } }.clipShape(.circle).overlay(Circle().strokeBorder(color, lineWidth: 4)).frame(width: 16, height: 16)
        }.accessibilityHidden(true)
    }
}
