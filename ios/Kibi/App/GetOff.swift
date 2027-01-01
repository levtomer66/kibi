import AVFoundation
import Observation
import SwiftUI

/// "Get off soon": follows a trip on every screen, until the rider stops it or the last ride is over. Works while the app is open.
@Observable final class GetOff {
    enum Lost { case no, waiting, denied }
    let trip: Trip, rides: [Leg]
    private(set) var watch: Watch?
    private(set) var lost = Lost.waiting
    private(set) var away = false
    @ObservationIgnored private var last = Date.distantPast
    @ObservationIgnored private var rung = -1
    @ObservationIgnored private let location: Location
    @ObservationIgnored private var player: AVAudioPlayer?
    @ObservationIgnored private var check: Task<Void, Never>?

    init(_ trip: Trip, _ location: Location) {
        self.trip = trip; rides = trip.rides; self.location = location
        UIApplication.shared.isIdleTimerDisabled = true   // the screen stays on
        location.follow { [weak self] in self?.moved($0) }
        check = Task { [weak self] in
            while !Task.isCancelled {
                // Tunnels and underground stations have no signal.
                guard let self else { return }
                if location.denied { lost = .denied } else if Date.now.timeIntervalSince(last) > 60 { lost = .waiting }
                try? await Task.sleep(for: .seconds(2))
            }
        }
    }
    private func moved(_ fix: Fix) {
        let old = watch
        guard let new = old?.follow(rides, fix) ?? Watch.begin(rides, fix) else { return }   // too rough to use
        if let old, new == old, !new.over, new.metres == nil { return }
        last = .now; lost = .no
        away = !new.over && offRoute(rides[new.leg], fix) > 1000
        if new.near, rung != new.leg { rung = new.leg; ring() }
        watch = new
    }
    func gotOff() { watch = watch?.next(rides) }
    func stop() {
        check?.cancel(); location.follow(nil); UIApplication.shared.isIdleTimerDisabled = false
        player?.stop(); player = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    /// Four short tones and vibrations. The sound also comes when the phone is set to silent, and lowers the rider's music.
    private func ring() {
        try? AVAudioSession.sharedInstance().setCategory(.playback, options: .duckOthers)
        try? AVAudioSession.sharedInstance().setActive(true)
        player = try? AVAudioPlayer(data: Self.tones); player?.play()
        Task {
            for _ in 0..<4 { AudioServicesPlaySystemSound(kSystemSoundID_Vibrate); try? await Task.sleep(for: .milliseconds(450)) }
            try? await Task.sleep(for: .seconds(1))
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
        if let w = watch ?? Optional(Watch(leg: rung)) { AccessibilityNotification.Announcement("יורדים בקרוב: \(rides[w.leg].to.name)").post() }
    }
    private static let tones: Data = {
        let rate = 22050, each = Int(0.45 * 22050)
        let samples = (0..<each * 4).map { i -> Int16 in
            let t = Double(i % each) / Double(rate), f = (i / each) % 2 == 1 ? 1175.0 : 880
            return t > 0.4 ? 0 : Int16(sin(2 * .pi * f * t) * 0.6 * exp(-t * 9) * 32000)
        }
        func bytes<T: FixedWidthInteger>(_ v: T) -> Data { withUnsafeBytes(of: v.littleEndian) { Data($0) } }
        let size = UInt32(samples.count * 2)
        var d = Data("RIFF".utf8) + bytes(36 + size) + Data("WAVEfmt ".utf8) + bytes(UInt32(16)) + bytes(UInt16(1)) + bytes(UInt16(1))
        d += bytes(UInt32(rate)) + bytes(UInt32(rate * 2)) + bytes(UInt16(2)) + bytes(UInt16(16)) + Data("data".utf8) + bytes(size)
        for s in samples { d += bytes(s) }
        return d
    }()
}
