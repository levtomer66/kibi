import SwiftUI

/// The reminder that is set.
struct ReminderCard: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        if let r = model.reminders.current {
            let day = Israel.day(r.at) == Israel.day(model.now) ? "" : "ב־\(Israel.text(r.at, "d.M")) "
            Beside(spacing: 8) {
                VStack(alignment: .leading, spacing: 2) { Text("תזכורת \(day)ב־\(clock(r.at))").rem(1.06, .bold); Text(r.body).small() }.fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                Button("ביטול") { animated { model.reminders.cancel() } }.buttonStyle(Plain()).accessibilityLabel("ביטול התזכורת")
            }
            .padding(.horizontal, 12).padding(.vertical, 8).card(18, .pick, floats: model.screen == .home)
            .accessibilityElement(children: .contain).accessibilityIdentifier("reminder")
        }
    }
}

/// Follows the trip on every screen of the app.
struct GetOffCard: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        if let g = model.getOff, !g.rides.isEmpty {
            let over = g.watch?.over == true, near = g.watch?.near == true, ride = g.rides[g.watch?.leg ?? 0], color = near ? Color(hex: 0x12263f) : .ink
            Beside(spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(near ? "יורדים בקרוב: \(ride.to.name)" : over ? "הנסיעה הסתיימה" : "נודיע לפני הירידה ב\(ride.to.name)").rem(near ? 1.2 : 1.06, .bold).accessibilityIdentifier("get off")
                    if !over {
                        if g.lost == .no {
                            if let m = g.watch?.metres { Text("עוד \(far(m)) בקו ישר" + (g.away ? " · נראה שאתם רחוקים מהמסלול" : "")).small(near ? color : .soft) }
                        } else { Text("\(g.lost == .denied ? "אין גישה למיקום, אז לא נוכל להתריע." : "אין קליטת מיקום כרגע.") לפי הלוח יורדים ב־\(clock(ride.end)).").small(near ? color : .warnText) }
                        if !near { Text("עובד רק כשהאפליקציה פתוחה והמסך דולק.").small() }
                    }
                }.fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                if near { Button("ירדתי") { animated { g.gotOff() } }.buttonStyle(Plain(color: color)) }
                Button(over ? "סגירה" : "ביטול") { model.stopWatching() }.buttonStyle(Plain(color: near ? color : .brand)).accessibilityLabel(over ? "סגירה" : "ביטול ההתראה")
            }
            .foregroundStyle(color).padding(.horizontal, 12).padding(.vertical, 8).card(18, near ? .sun : .pick, floats: model.screen == .home)
            .sensoryFeedback(.warning, trigger: near) { !$0 && $1 }
        }
    }
    private func far(_ m: Int) -> String { m < 1000 ? "\(max(10, rounded(Double(m) / 10) * 10)) מ׳" : String(format: "%.1f ק״מ", Double(m) / 1000) }
}

/// Fares can only be charged by apps that the Ministry of Transport approved, so this opens one of them.
/// The App Store page shows "Open" when the app is installed.
struct PayView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var open
    @State private var height = 300.0
    private let apps = [("hopon", "הופאון רב-פס", "https://apps.apple.com/app/id807807458"), ("moovit", "Moovit", "https://apps.apple.com/app/id498477945")]
    var body: some View {
        ScrollView {
            VStack(spacing: 10) {
                Text("תשלום על הנסיעה").rem(1.2, .bold).accessibilityAddTraits(.isHeader)
                Text("פותחים את אפליקציית התשלום וסורקים בה את הקוד שבאוטובוס.").rem(1.06).foregroundStyle(Color.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                ForEach(apps.sorted { a, b in a.0 == model.saved.payApp && b.0 != model.saved.payApp }, id: \.0) { a in
                    Button(a.1) { model.save { $0.payApp = a.0 }; open(URL(string: a.2)!) }.buttonStyle(Big(main: a.0 == model.saved.payApp))
                }
                Button("סגירה") { model.paying = false }.buttonStyle(Plain())
            }
            .padding(18).padding(.top, 10).onGeometryChange(for: Double.self) { $0.size.height } action: { height = $0 }
        }
        .foregroundStyle(Color.ink).tint(.brand).scrollBounceBehavior(.basedOnSize)
        .presentationDetents([.height(height)]).presentationDragIndicator(.visible).presentationBackground(Color.card)
        .environment(\.layoutDirection, .rightToLeft)
    }
}
