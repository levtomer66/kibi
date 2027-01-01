import SwiftUI

struct EditView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var size
    var body: some View {
        VStack(spacing: 0) {
            SearchField(label: "הבית", value: model.saved.home) { p in model.save { $0.home = p } }
            Divider().overlay(Color.line)
            SearchField(label: "העבודה", value: model.saved.work) { p in model.save { $0.work = p } }
        }.card()
        Text("התחנות שלי").rem(1.08, .bold).accessibilityAddTraits(.isHeader)
        if model.saved.stops.isEmpty { Text("עוד לא שמרתם תחנות. פותחים תחנה ולוחצים על ״שמירה״.").small() } else {
            VStack(spacing: 0) {
                ForEach(Array(model.saved.stops.enumerated()), id: \.element.id) { i, s in
                    VStack(spacing: 0) {
                        if i > 0 { Divider().overlay(Color.line) }
                        Beside(spacing: 4) {
                            VStack(alignment: .leading, spacing: 0) { Text(s.name).rem(1.06, .bold).accessibilityIdentifier("my stop"); if let c = s.code { Text("תחנה \(c)").small() } }.frame(maxWidth: .infinity, alignment: .leading)
                            HStack(spacing: 4) {
                                Button { model.move(i, by: -1) } label: { Image(systemName: "chevron.up") }.disabled(i == 0).accessibilityLabel("העברת \(s.name) למעלה")
                                Button { model.move(i, by: 1) } label: { Image(systemName: "chevron.down") }.disabled(i == model.saved.stops.count - 1).accessibilityLabel("העברת \(s.name) למטה")
                                Button("הסרה") { model.remove(s) }.buttonStyle(Plain(color: .offText)).accessibilityLabel("הסרה: \(s.name)")
                            }
                        }.padding(.vertical, 6)
                        ForEach(model.saved.lines.filter { $0.stopId == s.id }, id: \.self) { l in
                            Beside(spacing: 8) {
                                Badge(mode: l.mode, line: l.line); Text(l.headsign).rem(1.06).frame(maxWidth: .infinity, alignment: .leading)
                                Button("הסרה") { model.remove(l) }.buttonStyle(Plain(color: .offText)).accessibilityLabel("הסרה: \(l.line.isEmpty ? "" : "קו \(l.line) ")לכיוון \(l.headsign), מהתחנה \(s.name)")
                            }.padding(.vertical, 2)
                        }
                    }.transition(.opacity)
                }
            }
            .buttonStyle(Plain()).padding(.horizontal, 14).padding(.vertical, 2).card()
        }
    }
}
