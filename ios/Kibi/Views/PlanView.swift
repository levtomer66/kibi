import SwiftUI

struct PlanView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(spacing: 0) {
            SearchField(label: "מאיפה", value: model.from, fallback: model.location.me == nil ? nil : here) { model.setFrom($0) }
            Divider().overlay(Color.line)
            SearchField(label: "לאן", value: model.to, focus: model.to == nil) { model.setTo($0) }
        }
        .card()
        if let to = model.to {
            Flow(spacing: 8) {
                Button(model.saved.home?.name == to.name ? "✓ נשמר כבית" : "שמירה כבית") { model.keep(as: \.home) }
                Button(model.saved.work?.name == to.name ? "✓ נשמר כעבודה" : "שמירה כעבודה") { model.keep(as: \.work) }
            }.buttonStyle(Plain())
        }
        Choice(label: "זמן הנסיעה", options: [(AppModel.When.now, "עכשיו"), (.depart, "יציאה ב…"), (.arrive, "הגעה עד…")], chosen: model.when) { model.setWhen($0) }
        if model.when != .now {
            DatePicker("תאריך ושעה", selection: Binding { model.at } set: { model.setAt($0) }, in: Date.now.addingTimeInterval(-3600)...)
                .environment(\.timeZone, Israel.zone).environment(\.calendar, Israel.calendar).rem(1.06).padding(.horizontal, 14).padding(.vertical, 6).frame(minHeight: 48).card()
        }
        if model.start == nil {
            if model.location.denied { Text("אין גישה למיקום, אז צריך לבחור נקודת מוצא. אפשר לאשר גישה בהגדרות הטלפון.").small() } else if model.to != nil { Text("ממתינים למיקום שלכם. אפשר גם לבחור נקודת מוצא.").small() }
        }
        if model.trips == nil { Button(model.planning == .busy ? "מחפשים מסלולים…" : "הצגת מסלולים") { Task { await model.search() } }.buttonStyle(Big()).disabled(!model.canSearch) }
        if model.planning == .busy { Skeleton(rows: 2, height: 112) }
        if model.planning == .failed {
            KibiSays(mood: .stuck, say: model.online ? "נתקענו." : "אין קליטה.", text: model.online ? "תכנון הנסיעה לא זמין כרגע. כדאי לנסות שוב בעוד רגע." : "אין חיבור לרשת, ולכן אי אפשר לתכנן נסיעה.")
        }
        if let trips = model.trips { results(trips) }
    }

    @ViewBuilder private func results(_ trips: [Trip]) -> some View {
        if trips.isEmpty { KibiSays(say: "לשם אני לא מגיע.", text: "לא מצאנו מסלול. אפשר לנסות שעה אחרת או נקודה קרובה.") }
        if trips.count > 1 { Choice(label: "סידור המסלולים לפי", options: Order.allCases.map { ($0, $0.name) }, chosen: model.order) { model.setOrder($0) } }
        if model.hasEarlier { page(.earlier, "מוקדם יותר") }
        if let axis = Axis(trips.map { ($0.start, $0.end) }) {
            VStack(spacing: 10) {
                Scale(height: 20) { ForEach(axis.ticks, id: \.self) { Text(clock($0)).rem(0.88).monospacedDigit().foregroundStyle(Color.soft).spot(axis.place($0)) } }
                    .dynamicTypeSize(...DynamicTypeSize.xxLarge).padding(.horizontal, 30).accessibilityHidden(true)
                ForEach(sortTrips(trips, model.order)) { t in Button { model.open(t) } label: { Row(trip: t, axis: axis) }.buttonStyle(Squash()).accessibilityIdentifier("trip") }
            }
        }
        if model.paging == .failed { Text("לא הצלחנו לטעון עוד מסלולים. כדאי לנסות שוב.").small() }
        if model.hasLater { page(.later, "מאוחר יותר") }
    }
    private func page(_ side: AppModel.Paging, _ name: String) -> some View {
        Button { Task { await model.more(side) } } label: { Text(model.paging == side ? "מחפשים…" : name).frame(maxWidth: .infinity) }.buttonStyle(Plain()).disabled(model.paging == .earlier || model.paging == .later)
    }
}

/// One trip, drawn on the scale that all trips share.
private struct Row: View {
    let trip: Trip, axis: Axis
    var body: some View {
        let fare = estimateFare(trip.legs)
        VStack(alignment: .leading, spacing: 4) {
            Beside(spacing: 8) { Text(duration(trip.minutes)).rem(1.35, .bold); Spacer(minLength: 0); Text("\(clock(trip.start)) – \(clock(trip.end))").rem(1.06) }.monospacedDigit()
            TripBar(trip: trip, axis: axis).padding(.horizontal, 14).padding(.vertical, 5)
            Text([trip.rides.map { "\(kind($0.mode).name) \($0.line)".trimmingCharacters(in: .whitespaces) }.joined(separator: " ← "), trip.changes, trip.walkMinutes > 0 && trip.transfers > 0 ? "\(trip.walkMinutes) דק׳ הליכה" : ""].filter { !$0.isEmpty }.joined(separator: " · ")).small()
            if let fare {
                (Text("מחיר משוער: \(shekels(fare.total)), תעריף רגיל") + Text(fare.mayHaveChanged ? " · ייתכן שהשתנה" : "").foregroundStyle(Color.warnText) + Text(fare.cheaperDay.map { " · חופשי יומי: \(shekels($0))" } ?? "")).small()
            }
        }
        .multilineTextAlignment(.leading).padding(.horizontal, 16).padding(.vertical, 12).frame(maxWidth: .infinity, alignment: .leading).card()
        .accessibilityElement(children: .combine)
    }
}

/// Dots are walking, a gap is waiting.
private struct TripBar: View {
    let trip: Trip, axis: Axis
    @ScaledMetric(relativeTo: .body) private var unit = 16.0
    @State private var width = 300.0
    var body: some View {
        Scale(height: unit * 2.1) {
            ForEach(axis.ticks, id: \.self) { t in Up().stroke(Color.rule, style: StrokeStyle(lineWidth: 1, dash: [3, 3])).spot(axis.place(t), length: 0.001) }
            ForEach(trip.legs) { l in
                let from = axis.place(l.start), long = axis.place(l.end) - from, k = kind(l.mode), name = l.line.isEmpty ? k.name : l.line
                Group {
                    if k == .walk { Across().stroke(k.text, style: StrokeStyle(lineWidth: 5, lineCap: .round, dash: [0.1, 8])).padding(.horizontal, 2.5) } else {
                        // A name that is cut in half helps nobody.
                        RoundedRectangle(cornerRadius: 8).fill(k.fill).overlay { if long * width > Double(name.count) * unit * 0.62 + 6 { Text(name).rem(1, .bold).foregroundStyle(.white).lineLimit(1).fixedSize() } }.clipShape(.rect(cornerRadius: 8)).padding(.trailing, 2)
                    }
                }.spot(from, length: long)
            }
        }
        .onGeometryChange(for: Double.self) { $0.size.width } action: { width = $0 }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1).accessibilityHidden(true)
    }
}
private struct Across: Shape { nonisolated func path(in r: CGRect) -> Path { Path { $0.move(to: CGPoint(x: r.minX, y: r.midY)); $0.addLine(to: CGPoint(x: r.maxX, y: r.midY)) } } }
private struct Up: Shape { nonisolated func path(in r: CGRect) -> Path { Path { $0.move(to: CGPoint(x: r.minX, y: r.minY)); $0.addLine(to: CGPoint(x: r.minX, y: r.maxY)) } } }
