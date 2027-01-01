import Foundation

// Estimated price of a planned trip: regular fare, paid with a Rav-Kav or a payment app.
// The rules, their sources and the known misses are in docs/fares.md. Keep this file the same as lib/fares.ts.

nonisolated enum Prices {
    /// Prices in shekels by straight-line kilometres. `upTo` includes the edge.
    struct Band { var upTo, ride, rideNoVat: Double; var train: Double?; var day: Double; var dayWithTrain: Double? }
    static let from = "2025-04-25", checked = "2026-12-31"
    /// The fare order sets an update for this day. Whether it happens is not confirmed, so there are no newer prices here.
    static let mayChangeOn = "2027-01-25"
    static let bands = [
        Band(upTo: 15, ride: 8, rideNoVat: 6.77, train: 11.5, day: 17.5, dayWithTrain: 23),
        Band(upTo: 40, ride: 14.5, rideNoVat: 12.28, train: 21, day: 29, dayWithTrain: 32.5),
        Band(upTo: 75, ride: 19, rideNoVat: 16.1, train: 27, day: 37.5, dayWithTrain: 42),
        Band(upTo: 120, ride: 19, rideNoVat: 16.1, train: 30.5, day: 37.5, dayWithTrain: 47),
        Band(upTo: 225, ride: 30.5, rideNoVat: 25.84, train: 52.5, day: 60.5, dayWithTrain: 80.5),
        Band(upTo: .infinity, ride: 87.32, rideNoVat: 74, train: nil, day: 79.5, dayWithTrain: nil),
    ]
    static func band(_ km: Double) -> Band { bands.first { km <= $0.upTo } ?? bands[bands.count - 1] }
    /// 2026-12-31 as 31.12.2026.
    static func text(_ day: String) -> String { day.split(separator: "-").reversed().compactMap { Int($0) }.map(String.init).joined(separator: ".") }
}

nonisolated struct Fare: Equatable {
    struct Ride: Equatable { var train: Bool; var km: Double; var price: Double }
    var total: Double
    /// One entry per paid or free ride, in order. Trains that connect count as one ride.
    var rides: [Ride]
    /// Price of a day pass for the same rides, only when it is lower than the total.
    var cheaperDay: Double?
    /// The trip is on or after the day of the next planned price update.
    var mayHaveChanged: Bool
}

private nonisolated let trains: Set = ["RAIL", "HIGHSPEED_RAIL", "LONG_DISTANCE", "NIGHT_RAIL", "REGIONAL_FAST_RAIL", "REGIONAL_RAIL", "SUBURBAN"]
/// Buses, light rail, and the Haifa cable car and Carmelit share one price list.
private nonisolated let road: Set = ["BUS", "COACH", "TRAM", "SUBWAY", "FUNICULAR", "AERIAL_LIFT", "AREAL_LIFT", "CABLE_CAR"]

private nonisolated enum Eilat { case yes, no, unknown }
/// Rides to or from the Eilat area pay no VAT. The ministry's outline of that area is not in the app, so this is sure only
/// about the city itself and about everything north of the Hevel Eilot region.
private nonisolated func eilat(_ p: LegStop) -> Eilat { p.lat >= 30.25 ? .no : p.lat < 29.58 && p.lon > 34.88 ? .yes : .unknown }

/// Nil when there is nothing to pay for, or when any part of the price is not known.
nonisolated func estimateFare(_ legs: [Leg]) -> Fare? {
    var rides: [(leg: Leg, train: Bool)] = []
    for leg in legs where !leg.isWalk {
        let train = trains.contains(leg.mode)
        if leg.cancelled || (!train && !road.contains(leg.mode)) { return nil }
        // A train price is from the first station to the last one, also with a change of trains at a station on the way.
        if train, let last = rides.last, last.train, kilometres(last.leg.to, leg.from) < 0.5 {
            rides[rides.count - 1].leg.to = leg.to; rides[rides.count - 1].leg.end = leg.end
        } else { rides.append((leg, train)) }
    }
    guard let first = rides.first?.leg.start, let last = rides.last?.leg.start else { return nil }

    var priced: [Fare.Ride] = [], window: Date?, longest = 0.0, noVat = false   // `window`: when the 90 minutes of free transfers began
    for (r, train) in rides {
        let km = kilometres(r.from, r.to), b = Prices.band(km)
        if km.isNaN { return nil }
        longest = max(longest, km)
        var price: Double?
        if train { price = b.train; window = nil } else {
            let ends = [eilat(r.from), eilat(r.to)], short = km <= 15
            let free = short && window.map { r.start.timeIntervalSince($0) < 90 * 60 } ?? false
            if free { price = 0 } else if ends.contains(.yes) { price = b.rideNoVat; noVat = true } else if ends.contains(.unknown) { price = nil } else { price = b.ride }
            if short && !free { window = r.start }
        }
        guard let price else { return nil }
        priced.append(.init(train: train, km: km, price: price))
    }
    if Israel.day(first) < Prices.from { return nil }
    let total = priced.reduce(0) { $0 + $1.price * 100 }.rounded() / 100, b = Prices.band(longest)
    let pass = rides.contains { $0.train } ? b.dayWithTrain : b.day
    // A day pass runs from 04:00 to 03:59. Day prices without VAT were not checked.
    func passDay(_ d: Date) -> String { Israel.day(d.addingTimeInterval(-4 * 3600)) }
    let cheaper = pass.flatMap { !noVat && passDay(first) == passDay(last) && $0 < total ? $0 : nil }
    return Fare(total: total, rides: priced, cheaperDay: cheaper, mayHaveChanged: Israel.day(last) >= Prices.mayChangeOn)
}
