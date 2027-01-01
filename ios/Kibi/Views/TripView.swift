import SwiftUI

struct TripView: View {
    @Environment(AppModel.self) private var model
    let trip: Trip
    var body: some View {
        fare
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(trip.legs.enumerated()), id: \.offset) { i, l in Step(time: l.start, kind: kind(l.mode)) { leg(l, last: i == trip.legs.count - 1) } }
            Step(time: trip.end, kind: nil) { Text("הגעתם" + (model.to.map { " אל \($0.name)" } ?? "")).rem(1.06, .bold) }
        }
        .padding(.horizontal, 14).padding(.vertical, 16).card()
        Remind(trip: trip)
        if !trip.rides.isEmpty {
            if trip.isNow(model.now), model.getOff?.trip.id != trip.id { Button("התראה לפני הירידה") { model.watch(trip) }.buttonStyle(Big(main: false)) }
            let logged = model.isLogged(trip)
            Button(logged ? "✓ ביומן הנסיעות" : "הוספה ליומן הנסיעות") { model.toggleLogged(trip) }.buttonStyle(Big(main: false)).accessibilityAddTraits(logged ? .isSelected : [])
        }
        Text("הקישור לשיתוף כולל את נקודת המוצא ואת היעד.").small()
    }

    /// The estimated price, with what the rider has to know about it.
    @ViewBuilder private var fare: some View {
        if !trip.rides.isEmpty {
            VStack(alignment: .leading, spacing: 2) {
                if let f = estimateFare(trip.legs) {
                    Text("מחיר משוער: \(shekels(f.total))").rem(1.06, .bold)
                    Text("תעריף רגיל, בלי הנחות. המחירים נבדקו ב־\(Prices.text(Prices.checked)).").small()
                    if f.mayHaveChanged { Text("ב־\(Prices.text(Prices.mayChangeOn)) תוכנן עדכון מחירים, אז ייתכן שהמחיר השתנה.").small(.warnText) }
                    if let d = f.cheaperDay { Text("חופשי יומי עולה פחות: \(shekels(d)).").small() }
                    if f.rides.contains(where: { $0.price == 0 }) { Text("כולל מעבר חינם. בתשלום בכרטיס אשראי אין מעבר חינם.").small() }
                } else { Text("אין לנו הערכת מחיר לנסיעה הזאת.").rem(1.06) }
            }
            .padding(.horizontal, 16).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading).card()
        }
    }
    @ViewBuilder private func leg(_ l: Leg, last: Bool) -> some View {
        if l.isWalk {
            Text(last ? "הולכים ליעד" : "הולכים אל \(l.to.name)").rem(1.06, .bold)
            Text("\(l.minutes) דק׳" + (l.meters.map { " · \(rounded($0 / 10) * 10) מ׳" } ?? "")).small()
        } else {
            Beside(spacing: 8) { Badge(mode: l.mode, line: l.line); if !l.headsign.isEmpty { Text("לכיוון \(l.headsign)").rem(1.06, .semibold) } }
            Text("עולים ב\(l.from.name)" + (l.from.code.map { " (\($0))" } ?? "")).small()
            Text("יורדים ב\(l.to.name) ב־\(clock(l.end)), \(l.stops == 1 ? "אחרי תחנה אחת" : "אחרי \(l.stops) תחנות")").small()
            if l.cancelled { Text("הנסיעה בוטלה").small(.offText) }
            if let ref = l.lineRef, kind(l.mode) == .bus {
                Button(model.line?.ref == ref ? "הסתרת האוטובוסים (\(model.vehicles.count))" : "איפה האוטובוס?") { model.toggleLine(ref, l.line) }.buttonStyle(Plain()).padding(.leading, -6)
            }
        }
    }
}

/// One part of the trip, on a line in the colour of the ride.
private struct Step<Content: View>: View {
    @Environment(\.dynamicTypeSize) private var size
    @ScaledMetric(relativeTo: .body) private var unit = 16.0
    let time: Date, kind: Kind?
    @ViewBuilder var content: Content
    var body: some View {
        let wide = !size.isAccessibilitySize, column = wide ? unit * 3.5 : 0
        HStack(alignment: .top, spacing: 0) {
            if wide { Text(clock(time)).rem(1.06, .semibold).monospacedDigit().lineLimit(1).fixedSize().frame(width: column, alignment: .leading) }
            Color.clear.frame(width: 32, height: 1)
            VStack(alignment: .leading, spacing: 3) { if !wide { Text(clock(time)).rem(1.06, .semibold) }; content }.fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.bottom, kind == nil ? 0 : 18)
        .background(alignment: .topLeading) {
            ZStack(alignment: .top) {
                if let kind {
                    if kind == .walk { Line().stroke(kind.text, style: StrokeStyle(lineWidth: 4, lineCap: .round, dash: [0.1, 8])) } else { Rectangle().fill(kind.text).frame(width: 8) }
                }
                Circle().fill(kind == nil ? Color.ink : .card).overlay(Circle().strokeBorder(Color.ink, lineWidth: 3)).frame(width: 16, height: 16)
            }
            .frame(width: 16).padding(.top, 4).padding(.bottom, -6).padding(.leading, column + 4)
        }
        .accessibilityElement(children: .contain).accessibilityIdentifier("step")
    }
    private struct Line: Shape { nonisolated func path(in r: CGRect) -> Path { Path { $0.move(to: CGPoint(x: r.midX, y: r.minY)); $0.addLine(to: CGPoint(x: r.midX, y: r.maxY)) } } }
}

/// Offers a reminder for one trip.
private struct Remind: View {
    @Environment(AppModel.self) private var model
    let trip: Trip
    @State private var problem: Reminders.Problem?
    var body: some View {
        let leads = [5, 10, 20].filter { trip.start.timeIntervalSince(model.now) > Double($0 * 60 + 30) }
        if model.reminders.current?.tripId == trip.id { ReminderCard() } else if !leads.isEmpty {
            VStack(alignment: .leading, spacing: 6) {
                Text("תזכורת לפני היציאה").rem(1.08, .bold).accessibilityAddTraits(.isHeader)
                Flow(spacing: 8) {
                    ForEach(leads, id: \.self) { m in
                        Button { Task { problem = await set(m) } } label: { Text("\(m) דק׳ לפני").rem(1.06, .semibold).padding(.horizontal, 14).frame(minHeight: 44).background(Color.line, in: .rect(cornerRadius: 22)) }.buttonStyle(Squash())
                    }
                }
                switch problem {
                case .blocked: Text("ההתראות חסומות. אפשר לאשר אותן בהגדרות הטלפון.").small(.warnText)
                case .failed: Text("לא הצלחנו לקבוע תזכורת. כדאי לנסות שוב.").small(.warnText)
                case nil: if model.reminders.current != nil { Text("תזכורת חדשה תחליף את הקיימת.").small() }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
    private func set(_ m: Int) async -> Reminders.Problem? {
        let first = trip.rides.first.map { " \(kind($0.mode).name)\($0.line.isEmpty ? "" : " \($0.line)") ב־\(clock($0.start)) מ\($0.from.name)." } ?? ""
        return await model.reminders.set(.init(tripId: trip.id, at: trip.start.addingTimeInterval(Double(-m * 60)), leave: trip.start,
                                               body: "יציאה ב־\(clock(trip.start)) לפי הלוח\(model.to.map { " אל \($0.name)" } ?? "").\(first)"))
    }
}
