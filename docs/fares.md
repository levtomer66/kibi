# Fare rules in Israel

Phase 5, step 1. Checked on **31 December 2026**. Regular fare only, no discount
profiles. All prices are in shekels and include VAT unless noted.

The rules and today's prices are confirmed. Two things are not: the price from
25 January 2027, and train prices between towns with several stations, where two
official sources disagree. See [What we could not confirm](#what-we-could-not-confirm).

How to read this page:

- **Official**: written by the ministry, the Knesset or the fare order.
- **File**: read or counted by us in the ministry's data files.
- **Conclusion**: our own reading. Check it before relying on it.
- **Press**: reported by a news site, with no official text found.

## Short version

- The price depends on the **straight-line distance** and on whether the ride is on
  Israel Railways. Buses, light rail and the Haifa cable car and Carmelit share one price list.
- Rides up to 15 km cost 8 and include free transfers for 90 minutes. Longer rides do not.
- A train ride is always charged separately, and it also **ends** a running free-transfer window.
- The order sets the next price update for **25 January 2027**. Ministers reportedly
  agreed on 29 December 2026 to cancel it. We found no signed order.
- Measuring a straight line between the two stops gives the ministry's own price for 99.85% of
  the bus and light rail stop pairs in its file, and for 97.8% of the train station pairs.
- So the app can calculate bus and light rail prices, and needs only a small table for trains.

## Prices today

**Official.** Same figures in [S1], [S2] and [S3], apart from the differences noted below.

| Straight-line distance | Single: bus, light rail | Single: train | Day: no train | Day: with train | Month: no train | Month: with train |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| up to 15 km | 8 | 11.5 | 17.5 | 23 | 315 | 323 |
| over 15, up to 40 | 14.5 | 21 | 29 | 32.5 | 315 | 323 |
| over 40, up to 75 | 19 | 27 | 37.5 | 42 | 315 | 464 |
| over 75, up to 120 | 19 | 30.5 | 37.5 | 47 | 315 | 684 |
| over 120, up to 225 | 30.5 | 52.5 | 60.5 | 80.5 | 315 | 684 |
| over 225 | 74 | none | 79.5 | none | 684 | 684 |

- These prices have applied since 25 April 2025 [S4].
- "Area 1" month pass: 139. For bus rides up to 40 km that start and end inside
  the listed areas outside the big metropolitan regions [S1] [S5].
- The order marks the 74 as **not including VAT** [S1]. That is the price for a ride to or from the
  Eilat area, which pays no VAT. Elsewhere a bus ride over 225 km costs 87.32 [D2].

**Bus rides that start or end in the Eilat area (zone 901) cost less, because there is no VAT**
(official, [D1] [D2]):

| Distance | up to 15 | up to 40 | up to 120 | up to 225 | over 225 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Single | 6.77 | 12.28 | 16.10 | 25.84 | 74.00 |

In [D1], all 4,250 stop pairs with an end inside zone 901 use these prices, and no other pair does.

Differences between official pages:

| Item | Differs | Use | Why |
| --- | --- | --- | --- |
| Bus, 120 to 225 km | 32.5 on the April 2025 page [S4] | 30.5 | Order, current ministry table, price committee and Knesset all say 30.5 [S1] [S3] [S6] [S7] |
| Light rail, 15 to 40 km | 15 in the rail order [S2] | 14.5 | Bus and light rail order says 14.5, and the price committee lowered it on purpose [S1] [S6] |

## Rules

| Rule | Official source says | Source |
| --- | --- | --- |
| Distance | A band of straight-line kilometres from the origin to the destination, not the length of the route. In the file this matches stop to stop. | [S1] [S2] section 1, [D1] |
| Band edges | "Up to" includes the edge: 15 km is still in the first band. | [S1] [S2] tables |
| Train stations | Between towns with several stations, the price uses the shortest range between the towns. | [S2] schedule, item 2 |
| Transfers | A single ride of up to 15 km includes further rides of up to 15 km for 90 minutes from the **first** validation. Bus, light rail and cable car only. | [S1] [S2] schedule, item 4 |
| Transfer price gap | Changing from bus to light rail costs the difference between the two fares. Today that is 0. | [S1] item 4, table |
| Train | Not part of any free transfer. A train ride cuts off the rest of the 90 minutes. | [S1] [S2] item 4 |
| Bank or credit card, or paying for someone else in an app | Full price and no free transfer. | [S1] [S2] section 7A |
| Every boarding | Must be validated, even when it is free. | [S8] |

**When a second ride is charged (conclusion from the rules above):**

- Both rides up to 15 km, no train, second boarding within 90 minutes: free.
- Any ride over 15 km: every ride is charged, including a short one before or after it.
- Any train ride: charged on its own. A bus after the train starts a new paid ride,
  even if an earlier bus was less than 90 minutes ago.

**The 15 km limit applies to each ride, not to the whole trip (planner).** Petah Tikva to
Bat Yam, about 17 km, costs 14.5 on one vehicle but 8 with a change, because each ride is
under 15 km (example 7 below). The ministry's 2022 Q&A reads differently: it speaks of
distance from the first boarding stop [S9]. We follow the current planner.

## Caps and passes

- **Payment apps (official):** the bill must use the cheapest mix of single, day and
  month prices for the rides taken [S1] item 6, [S2] item 5. So a day or month price works as a cap.
  A day runs 04:00 to 03:59. A month runs from the 25th to the 24th.
- **Rav-Kav (conclusion):** the order gives this automatic cap only to payment apps.
  With stored value, the rider has to buy the pass.
- **Day pass:** unlimited rides within its distance, until 04:00 at the latest [S10].
- **Month pass, 315:** buses and light rail nationwide, up to 225 km per ride. No trains [S5].
- **Month pass with train:** the distance limit applies to the train part [S5].

## What changes in 2027

| Date | What | Status |
| --- | --- | --- |
| Until 24 January 2027 | Prices above stay | Official: the order's next update is on the 25th [S1] [S2] |
| 25 January 2027 | Update by the cost index, plus 4% | In the order as a temporary provision [S1] [S2]. **Reportedly cancelled, not confirmed** |
| 25 June 2027 | Normal yearly update, also index plus 4% | In the order [S1] [S2] |
| 9 September 2027 | Some regional discounts end | In the order [S2]. Does not affect the regular fare |

How the January date came about:

- 23 June 2026, **official**: the ministry said prices stay unchanged until the end of 2026,
  and that it wants to abolish the automatic index link [S11].
- 29 and 30 December 2026, **press**: the transport and finance ministers agreed to stop the January
  increase from 8 to 9 [P1] [P2]. The reports say it is not clear whether this covers trains and
  passes, or where the money comes from. A later increase to 10 in June is still possible.
- We found no signed order and no ministry notice about this decision.

**How large would it be?** The Knesset calculated about 7.5% for the same index period (3.54% plus 4%)
[S12]. By our arithmetic 8 becomes 8.60, and the order's rounding to the nearest half shekel gives
8.5. The press says 9. We could not explain the gap, so **do not put any 2027 price in the app
until the ministry publishes a table.**

**Consequence for the app (conclusion):** store prices with a start date, show the date they were
checked, and check [S3] again just before 25 January and 25 June.

## The ministry's files

Directory: <https://gtfs.mot.gov.il/gtfsfiles/>, listed on 31 December 2026. With the owner's approval
we downloaded the three files marked "read". They are not in this repository.

| File | Bytes | Changed | Fare content |
| --- | ---: | --- | --- |
| `israel-public-transportation.zip` | 151,578,252 | 30 Dec 2026 | **Read.** Main GTFS, with `fare_rules` and `fare_attributes` |
| `tariff_2022.zip` | 3,223 | 17 Dec 2025 | **Read.** Price list by distance and zone, discount profiles |
| `zones_2022.zip` | 62,707 | 23 Dec 2024 | **Read.** Polygons of zones 99, 901, 902, 905 and 999 |
| `Gtfs_10_days.zip` | 298,781,678 | 30 Dec 2026 | New format. Will replace the main file [S13] |
| `Tariff.zip` | 105,086 | 30 Dec 2026 | Old 2016 reform. Not needed |
| `ChargingRavKav.zip` | 340,047 | 6 Sep 2026 | Charging points. No fares |
| `RouteNetworksByDate_10_Days.zip` | 71,583 | 30 Dec 2026 | Line clusters. No fares |
| `ClusterToLine.zip` | 24,376 | 30 Dec 2026 | Not in the current guide. By its name, line clusters |
| `TripIdToDate.zip` | 6,031,053 | 30 Dec 2026 | Not in the current guide. By its name, trip dates |

### `fare_attributes.txt`: 398 bytes, 15 rows

Columns: `fare_id,price,currency_type,payment_method,transfers,agency_id,transfer_duration`.
Every row has `ILS`, payment 0, transfers 0 and an empty `agency_id`. All the prices:

| Group | `fare_id` = price |
| --- | --- |
| Bus, light rail | 201 = 8.00, 202 = 14.50, 204 = 19.00, 205 = 30.50, 206 = 87.32 |
| Train | 211 = 11.50, 212 = 21.00, 213 = 27.00, 214 = 30.50, 215 = 52.50 |
| Eilat area, no VAT | 221 = 6.77, 222 = 12.28, 224 = 16.10, 225 = 25.84, 226 = 74.00 |

### `fare_rules.txt`: 18,250,803 bytes, about 972,000 rows

Columns: `fare_id,route_id,origin_id,destination_id,contains_id`. Example rows:

    201,,3721,46097,       bus, up to 15 km
    206,,10236,37178,      bus, over 225 km
    226,,11615,39522,      Eilat area, over 225 km
    211,,17116,17014,      train, up to 15 km

- 968,008 rows give a price for a pair of stops, with one price per pair.
- 4,378 rows give one price for a whole line: a `route_id` and no stops.
- For buses, `origin_id` and `destination_id` are the `zone_id` in `stops.txt`. In practice each stop is
  its own zone: `zone_id` equals `stop_code` for 35,461 of 35,537 stops.
- Train stations have an **empty** `zone_id`. Their rows use the `stop_code`, 17000 to 17123.
- The guide [S13] describes separate rows and `fare_id` numbers per operator. The main file has neither. The
  guide may describe `Gtfs_10_days.zip`, which we did not open.

### `tariff_2022.csv`: 22,359 bytes

Columns: `PredefinedCode`, `PredefinedCodeDesc`, `ETT`, `ETTDesc`, `FareCode`, `FareCodeDesc`,
`OutterRing`, `Transportion`, `Price`, `PrePaid`, `PostPaid`, `FromDate`, `ToDate`, `FromZones`,
`ToZones`, `ColorCode`, `ColorName`. It holds single, day and month prices. `OutterRing` is the largest
distance. Shortened example: code 957, `Monthly`, over 225 km, all vehicles including `Train`, price 684,
from 25/04/2025 to 01/01/2200. The regular prices match the ministry's table [S3].
**It has no 2027 prices.**

### Is it enough to price a Transitous trip?

**Yes for the price of each ride. No for the trip total.**

- **Matching (checked in `tests/fixtures/plan.json`):** the `stopId`, such as `il-Israel-MOT_48920`,
  ends with the ministry's `stop_id`, and `stopCode` is the `stop_code`. Bus 490 gives 19 and the
  Tel Aviv to Jerusalem train gives 27. Bus 39א has a one-price line row.
- **Coverage:** we took one trip for each line and shape and looked up every ride on it. The file prices
  99.98% of bus rides, all light rail rides and 96.3% of train rides.
- **Missing:** `transfers` is always 0, so the 90-minute rule, day and month prices and the cheapest
  mix are not described. We have to write those rules.
- Transitous gives `distance` only for walking in our saved trips. For other legs, use the coordinates.

### Does our calculation match the file?

Straight line between the two stops, then the price bands, against every stop-pair row we could place:

| Rows | Pairs | Same price | Where it differs |
| --- | ---: | ---: | --- |
| Bus and light rail | 963,557 | 962,123 (99.85%) | 1,387 of 1,434 are within 0.5 km of a band edge |
| Eilat area | 4,274 | 4,268 (99.86%) | All 6 are within 0.35 km of an edge |
| Train | 4,555 | 4,453 (97.8%) | Ours is too high in 100 and too low in 2 |

- **Trains:** most of the misses fit the order's shortest-range rule for towns with several stations.
- **One-price lines:** the 8 applies to the whole line, even where two stops are a little more than 15 km
  apart. That is about 5,900 of 2.77 million rides, up to 18 km. Ours would say 14.5.

## Example prices

**Official**, from the ministry's trip planner [D3] on 31 December 2026, regular profile, with its price
display on. The planner says it is in a trial period and that its routes are recommendations.
"Day" and "Month" are the pass prices it shows for the same trip.

| # | Trip | Rides | Single | Day | Month |
| --- | --- | --- | ---: | ---: | ---: |
| 1 | Tel Aviv Savidor to Tel Aviv Levinsky | One city bus (60), or light rail R1 | 8 | 17.5 | 315 |
| 2 | Jerusalem, Malha Mall to Pisgat Ze'ev | Bus 31, bus 541, light rail L1 | 8 | 17.5 | 315 |
| 3 | Rehovot to Rishon LeZion | Bus 164, or bus 164 then 74 | 8 | 17.5 | 315 |
| 4 | Yavne to Ashdod | Bus 45 | 8 | 17.5 | 315 |
| 5 | Yavne to Ashdod | Train, then bus 1 | 19.5 = 11.5 + 8 | 23 | 323 |
| 6 | Petah Tikva to Bat Yam, about 17 km | Light rail R1 all the way, or bus 1 all the way | 14.5 | 29 | 315 |
| 7 | The same | Light rail R1, then bus 83 | 8 | 17.5 | 315 |
| 8 | Ashdod to Tel Aviv | Bus 281 | 14.5 | 29 | 315 |
| 9 | Ashdod to Tel Aviv | Bus 320, then bus 50 | 22.5 = 14.5 + 8 | 29 | 315 |
| 10 | Ashdod to Tel Aviv | Bus 29, then train | 29 = 8 + 21 | 32.5 | 323 |
| 11 | Tel Aviv to Jerusalem | Train | 27 | 42 | 464 |
| 12 | Tel Aviv to Jerusalem | Bus 490, then bus 615 | 27 = 19 + 8 | 37.5 | 315 |
| 13 | Tel Aviv to Be'er Sheva | Bus 370 | 19 | 37.5 | 315 |
| 14 | Tel Aviv to Be'er Sheva | Train | 30.5 | 47 | 684 |
| 15 | Tel Aviv to Be'er Sheva | Buses 300, 594 and 343 | 43.5 = 3 × 14.5 | 29 | 315 |
| 16 | Tel Aviv to Eilat | Bus 390 | 74 | 79.5 | 684 |
| 17 | Tel Aviv to Eilat | Bus 370, then bus 397 | 44.84 = 19 + 25.84 | 60.5 | 315 |
| 18 | Haifa Hof HaCarmel to Acre | Train | 21 | 32.5 | 323 |
| 19 | Haifa Hof HaCarmel to Acre | Bus 49, bus 4, then bus 272 | 22.5 = 8 + 14.5 | 29 | 315 |

What they show (conclusion):

- Each ride is priced by its own straight line, and the prices are added.
- Changing vehicles can be cheaper than a direct ride (6 and 7, 16 and 17) or dearer than a day pass (15).
- In 18 the planner and the ministry's own file **disagree**: the file says 11.5. See below.

Good test cases for the app: 1, 2, 5, 7, 9, 10, 12, 15 and 17.

## What we could not confirm

- **Prices from 25 January 2027:** no signed order or official notice that cancels the update, or says
  what it covers. Check [S3] and the ministry's notices in the week before.
- **Trains between towns with several stations:** Haifa Hof HaCarmel to Acre is 19.0 km in a straight line.
  The planner charges 21, the band for that distance [D3]. The ministry's file says 11.5 [D1], which
  fits the order's shortest-range rule [S2]. We do not know what the rider is really charged. About 100 of 4,555 station pairs are affected.
- Israel Railways' own page: `rail.co.il` answered with a bot check, which we did not try to pass.
  Train prices here come from the order and the ministry.
- The orders in the official gazette. We read the consolidated text on Hebrew Wikisource, which
  is not an official copy. Nevo refused the request. The prices match the ministry's own table.
- `pti.org.il`, the ministry's information site: its certificate was invalid.
- Day prices for a bus ride and a train ride together: for a 14.5 bus and an 11.5 train the planner shows 29, which
  is the day price without a train. We could not explain it from the table.
- That a train ride cuts off the 90 minutes: this is in the order, but no planner result tested it.

## Recommendation

**The simplest calculation that is right for regular single fares:**

1. Drop the walking legs.
2. **Bus, light rail and cable car:** measure the straight line between the boarding and alighting stops, and
   take the price from the bus column. If either stop is in the Eilat area, use the prices without VAT.
3. **Train (`agencyId` 2):** look up the two station codes in a small table made from `fare_rules`, about
   4,600 rows. If the pair is missing, use the straight line and the train column.
4. Go through the rides in order. A non-train ride of up to 15 km is free if a paid
   non-train ride of up to 15 km was validated less than 90 minutes earlier, with no train in between.
5. Add up the rest, and show it as an estimate with the date the prices were checked.
6. Do not lower the total to a day price. If the day price is lower, mention it next to the total.

The app does not need the 18 MB `fare_rules` file. For trains we prefer the file to the planner because the order
supports it. To avoid the choice at first, use the straight line for trains too: that matches the planner in all
our examples, but differs from the file for 2.2% of pairs.

**Cases it gets wrong:**

- Rides within about half a kilometre of 15, 40, 75, 120 or 225 km. This is rare.
- Rides of 15 to 18 km on a line with one price: ours says 14.5 and the ministry says 8.
- Trains between towns with several stations, if the planner is right and the file is wrong.
- Riders with a pass, a discount, or an app that has already reached a day or month cap.
- Payment by bank card: there is no free transfer, so ours is too low.
- A delay that pushes the second boarding past 90 minutes.
- Trips after a price update, until the table is changed.
- Shared taxis, which have their own price order that we did not check.

## Sources

"Seen" means read on 31 December 2026.

| Ref | Source | Date |
| --- | --- | --- |
| S1 | [Fare order for buses and light rail, 2022, consolidated text][S1] | Page changed 28 Aug 2026, seen |
| S2 | [Fare order for trains and cable car, 2022, consolidated text][S2] | Page changed 28 Aug 2026, seen |
| S3 | [Ministry: current price table][S3] | No date on page, seen |
| S4 | [Ministry: prices from 25 April 2025][S4] | Updated 22 Apr 2025, seen |
| S5 | [Ministry: month passes][S5] | No date on page, seen |
| S6 | [Price committee decision, new fares][S6] | 25 Mar 2025, seen |
| S7 | [Knesset research centre, fares after the reform][S7] | 6 May 2026, seen |
| S8 | [Ministry: single ride][S8] | No date on page, seen |
| S9 | [Ministry Q&A on the 2022 reform, copy hosted by the news site Davar][S9] | April 2022, seen |
| S10 | [Ministry: day pass][S10] | No date on page, seen |
| S11 | [Ministry: prices will not rise in 2026][S11] | 23 Jun 2026, seen |
| S12 | [Knesset research centre, price change analysis][S12] | 2 Dec 2025, seen |
| S13 | [Ministry: GTFS developer guide, version 4][S13] | 9 Sep 2026, seen |
| D1 | [Ministry: main GTFS file][D1], `fare_rules`, `fare_attributes`, `stops`, `routes`, `trips`, `stop_times` | 30 Dec 2026, downloaded 31 Dec 2026 |
| D2 | [Ministry: `tariff_2022.zip`][D2] and [`zones_2022.zip`][D2b] | 17 Dec 2025 and 23 Dec 2024, downloaded 31 Dec 2026 |
| D3 | [Ministry: trip planner][D3], ten searches | Live, seen early afternoon, 31 Dec 2026 |
| P1 | [Arutz 7: January increase cancelled][P1] | 29 Dec 2026, seen |
| P2 | [Br7: fare stays at 8][P2] | Updated 30 Dec 2026, seen |

[S1]: https://he.wikisource.org/w/index.php?oldid=3079465
[S2]: https://he.wikisource.org/w/index.php?oldid=3079456
[S3]: https://bus.gov.il/FaresDistance
[S4]: https://www.gov.il/he/pages/prices_update_2025
[S5]: https://bus.gov.il/Annual-Pass
[S6]: https://www.gov.il/BlobFolder/dynamiccollectorresultitem/decision_25032025/he/decision_and_directives_decision_25032025.pdf
[S7]: https://fs.knesset.gov.il/globaldocs/MMM/6192d1fa-5749-f111-a13e-005056aa7c52/2_6192d1fa-5749-f111-a13e-005056aa7c52_11_21537.pdf
[S8]: https://bus.gov.il/SingleRide
[S9]: https://static.davar1.co.il/www/uploads/2022/04/%D7%A9%D7%90%D7%9C%D7%95%D7%AA-%D7%95%D7%AA%D7%A9%D7%95%D7%91%D7%95%D7%AA-%D7%93%D7%A8%D7%9A-%D7%A9%D7%95%D7%95%D7%94-3.4.22-.pdf
[S10]: https://bus.gov.il/Day-Pass
[S11]: https://www.gov.il/he/pages/news_23-06
[S12]: https://fs.knesset.gov.il/25/Committees/25_cs_mmm_10914252.pdf
[S13]: https://www.gov.il/BlobFolder/generalpage/gtfs_general_transit_feed_specifications/he/Gtfs_Documentation_v4.pdf
[D1]: https://gtfs.mot.gov.il/gtfsfiles/israel-public-transportation.zip
[D2]: https://gtfs.mot.gov.il/gtfsfiles/tariff_2022.zip
[D2b]: https://gtfs.mot.gov.il/gtfsfiles/zones_2022.zip
[D3]: https://route.bus.gov.il/
[P1]: https://www.inn.co.il/news/714476
[P2]: https://br7news.co.il/he/news/news-1797577005
