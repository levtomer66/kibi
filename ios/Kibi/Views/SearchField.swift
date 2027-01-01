import SwiftUI

/// Searches an address, a place or a stop. `fallback` is the place that counts when none is chosen, such as the rider's location.
struct SearchField: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var size
    let label: String, value: Place?
    var fallback: String?
    var focus = false
    let pick: (Place?) -> Void
    @State private var text: String?   // nil: not being edited
    @State private var found: [Place]?
    @State private var failed = false
    @FocusState private var focused: Bool
    private var query: String { text?.trimmingCharacters(in: .whitespaces) ?? "" }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 4) {
                let field = TextField("כתובת, מקום או תחנה", text: Binding { text ?? value?.name ?? fallback ?? "" } set: { if $0 != (text ?? value?.name ?? fallback ?? "") { text = $0 } })
                    .rem(1.06).focused($focused).submitLabel(.search).autocorrectionDisabled().frame(minHeight: 50).accessibilityLabel(label)
                    .onSubmit { if let first = found?.first { choose(first) } }
                let name = Text(label).small().accessibilityHidden(true)
                if size.isAccessibilitySize { VStack(alignment: .leading, spacing: 0) { name.padding(.top, 6); field } } else { name.frame(width: 62, alignment: .leading); field }
                if value != nil || !query.isEmpty { Button { choose(nil) } label: { Image(systemName: "xmark") }.buttonStyle(Plain(color: .soft)).accessibilityLabel("ניקוי \(label)") }
            }
            .padding(.leading, 14)
            if query.count >= 2 {
                VStack(alignment: .leading, spacing: 0) {
                    if failed { note("החיפוש לא זמין כרגע. כדאי לנסות שוב.") }
                    else if let found {
                        if found.isEmpty { note("לא מצאנו מקום כזה. אפשר לנסות רחוב ועיר.") }
                        ForEach(Array(found.enumerated()), id: \.offset) { _, p in
                            Divider().overlay(Color.line)
                            Button { choose(p) } label: {
                                VStack(alignment: .leading, spacing: 1) { Text(p.name).rem(1.06, .semibold); if let d = p.detail, !d.isEmpty { Text(d).small() } }
                                    .multilineTextAlignment(.leading).padding(.horizontal, 14).padding(.vertical, 8).frame(maxWidth: .infinity, minHeight: 50, alignment: .leading)
                            }.buttonStyle(Squash()).accessibilityIdentifier("found")
                        }
                    } else { note("מחפשים…") }
                }
            }
        }
        .onAppear { if focus { focused = true } }
        // The old words are chosen, so that typing replaces them. Emptying the field is not a choice.
        .onChange(of: focused) { if focused { DispatchQueue.main.async { UIApplication.shared.sendAction(#selector(UIResponder.selectAll(_:)), to: nil, from: nil, for: nil) } } else if query.isEmpty { text = nil } }
        .task(id: query) {
            found = nil; failed = false
            guard query.count >= 2, (try? await Task.sleep(for: .milliseconds(350))) != nil else { return }
            do { let all = try await API.geocode(query, near: model.searchNear); if !Task.isCancelled { found = all } } catch { if !Task.isCancelled { failed = true } }
        }
    }
    private func note(_ t: String) -> some View { Text(t).small().padding(14).frame(maxWidth: .infinity, alignment: .leading) }
    private func choose(_ p: Place?) { text = nil; focused = false; pick(p) }
}
