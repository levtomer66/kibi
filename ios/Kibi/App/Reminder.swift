import Foundation
import Observation
import UserNotifications

/// "Time to leave". One reminder at a time, set on the phone itself: no server and no push address are needed.
@Observable final class Reminders: NSObject, UNUserNotificationCenterDelegate {
    struct Reminder: Codable, Equatable { var tripId: String; var at: Date; var leave: Date; var body: String }
    enum Problem { case blocked, failed }
    private(set) var current: Reminder?
    private static let id = "leave"
    private var center: UNUserNotificationCenter { .current() }

    override init() { super.init(); center.delegate = self; look() }

    /// Forgets a reminder when the time to leave is over.
    func look() {
        let kept = Store.read("reminder", Reminder.self)
        current = kept.flatMap { $0.leave > .now ? $0 : nil }
    }
    func cancel() {
        center.removePendingNotificationRequests(withIdentifiers: [Self.id]); center.removeDeliveredNotifications(withIdentifiers: [Self.id])
        Store.remove("reminder"); current = nil
    }
    func set(_ r: Reminder) async -> Problem? {
        guard (try? await center.requestAuthorization(options: [.alert, .sound])) == true else { return .blocked }
        let c = UNMutableNotificationContent(), minutes = rounded(r.leave.timeIntervalSince(r.at) / 60)
        c.title = "יוצאים בעוד \(minutes) דקות"; c.body = r.body; c.sound = .default
        do {
            // The same id, so a new reminder replaces the old one.
            try await center.add(UNNotificationRequest(identifier: Self.id, content: c, trigger: UNTimeIntervalNotificationTrigger(timeInterval: max(1, r.at.timeIntervalSinceNow), repeats: false)))
        } catch { return .failed }
        guard Store.write(r, "reminder") else { cancel(); return .failed }
        current = r
        return nil
    }
    /// Also while the app is open.
    nonisolated func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification) async -> UNNotificationPresentationOptions { [.banner, .list, .sound] }
}
