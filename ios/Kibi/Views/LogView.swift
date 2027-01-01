import CoreTransferable
import SwiftUI
import UniformTypeIdentifiers

struct LogView: View {
    @Environment(AppModel.self) private var model
    @State private var asking = false
    private func day(_ d: Date) -> String { Israel.text(d, "EEE, d.M") }

    var body: some View {
        if model.rides.isEmpty { KibiSays(mood: .asleep, say: "עוד לא נסענו.", text: "היומן ריק. מתכננים נסיעה, פותחים מסלול ולוחצים על ״הוספה ליומן״.") }
        ForEach(byMonth(model.rides)) { m in
            VStack(alignment: .leading, spacing: 2) {
                let name = Israel.text(m.rides[0].start, "LLLL yyyy")
                HStack { Text(name).accessibilityAddTraits(.isHeader); Spacer(); Text(shekels(m.total)).contentTransition(.numericText()).accessibilityIdentifier("total") }.rem(1.08, .bold)
                Text((m.rides.count == 1 ? "נסיעה אחת" : "\(m.rides.count) נסיעות") + (m.unpriced == 0 ? "" : m.unpriced == m.rides.count ? ", בלי מחיר ידוע" : m.unpriced == 1 ? ", אחת מהן בלי מחיר ידוע" : ", \(m.unpriced) מהן בלי מחיר ידוע")).small()
                VStack(spacing: 0) {
                    ForEach(m.rides) { r in
                        VStack(spacing: 0) {
                            if r.id != m.rides[0].id { Divider().overlay(Color.line) }
                            Beside(spacing: 8) {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text("\(r.from) ← \(r.to)").rem(1.06, .semibold)
                                    Text("\(day(r.start)), \(clock(r.start)) · \(r.price.map(shekels) ?? "אין מחיר")").small()
                                    Flow(spacing: 6) { ForEach(Array(r.lines.enumerated()), id: \.offset) { Badge(mode: $1.mode, line: $1.line) } }
                                }.fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                                Button("מחיקה") { model.remove(r) }.buttonStyle(Plain(color: .offText)).accessibilityLabel("מחיקה: \(r.from) אל \(r.to), \(day(r.start)) \(clock(r.start))")
                            }.padding(.vertical, 9)
                        }.transition(.opacity).accessibilityElement(children: .contain).accessibilityIdentifier("ride")
                    }
                }.padding(.horizontal, 14).card().padding(.top, 6)
            }
        }
        if !model.rides.isEmpty {
            Text("המחירים משוערים, בתעריף רגיל. מעבר חינם מחושב רק בתוך מסלול אחד, ולכן הסכום יכול להיות גבוה ממה ששילמתם.").small()
            ShareLink(item: RideFile(text: toCsv(model.rides)), preview: SharePreview("kibi-rides.csv")) { Text("ייצוא לקובץ") }.buttonStyle(Big(main: false))
            Button { asking = true } label: { Text("מחיקת כל היומן").frame(maxWidth: .infinity) }.buttonStyle(Plain(color: .offText))
                .alert("למחוק את כל היומן?", isPresented: $asking) { Button("מחיקת הכול", role: .destructive) { model.removeAllRides() }; Button("ביטול", role: .cancel) {} } message: { Text("אי אפשר לשחזר אותו.") }
        }
        Text("היומן שמור רק בטלפון הזה, ונמחק אם מוחקים את האפליקציה.").small()
    }
}

nonisolated struct RideFile: Transferable {
    let text: String
    static var transferRepresentation: some TransferRepresentation {
        DataRepresentation(exportedContentType: .commaSeparatedText) { Data($0.text.utf8) }.suggestedFileName("kibi-rides.csv")
    }
}
