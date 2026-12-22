import SwiftUI
import Charts
import OlaiCore

// Loans v11 building blocks (design spec 17 and 20.B): the snapshot of numbers, the home -> bank scene,
// the hero card, the "Property and loan" card and the "How each payment changed" chart.

// MARK: - Snapshot

/// Everything the Loans screen shows, computed once from `AppData` by the Core. `now` is a parameter.
struct LoanSnapshot {
    let name: String
    let schedule: [EMIEntry]
    let state: LoanState
    let flow: LoanProgress?
    let params: LoanFlowParams
    let summary: LoanSummaryData
    let granularity: SplitGranularity
    let series: [SplitPoint]
    let principalShare: Int
    let interestShare: Int
    let prepayRows: [PrepaymentRow]
    let prepayTotals: PrepaymentTotals
    let markers: [PrepayMarker]
    let monthsPaid: Int
    let closedMonth: String
    let finalPrepayment: Double?
    let outstanding: Double

    var isClosed: Bool { state == .closed }
    var repaidPercent: Int { Int((params.pct * 100).rounded()) }

    init?(data: AppData, now: LocalDate) {
        let schedule = data.emiSchedule
        guard !schedule.isEmpty else { return nil }
        let loan = data.homeLoan

        let state = Loans.loanState(schedule, now: now, closedOn: loan.closedOn)
        let flow = Loans.flowAmounts(schedule, now: now, state: state)
        let summary = Loans.loanSummary(
            homeLoan: loan,
            schedule: schedule,
            transactionsTotal: Loans.transactionsTotal(data.extras["constructionTransactions"])
        )
        let granularity = Loans.splitGranularity(schedule)
        let series = Loans.splitSeries(schedule, granularity: granularity)
        let shares = Loans.splitShares(series)
        let rows = Loans.prepaymentRows(schedule, now: now, annualRate: summary.rate)

        let trimmedName = (loan.loanName ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        self.name = trimmedName.isEmpty ? tr("loans.defaultName") : trimmedName
        self.schedule = schedule
        self.state = state
        self.flow = flow
        self.params = Loans.flowParams(paid: flow?.paid ?? 0, remaining: flow?.remaining ?? 0, closed: state == .closed)
        self.summary = summary
        self.granularity = granularity
        self.series = series
        self.principalShare = shares.principalPct
        self.interestShare = shares.interestPct
        self.prepayRows = rows
        self.prepayTotals = Loans.prepaymentTotals(rows)
        self.markers = Loans.prepaymentMarkers(rows, series: series, granularity: granularity)
        self.monthsPaid = Loans.monthsElapsed(schedule, now: now)
        self.closedMonth = Loans.closedMonthLabel(schedule, closedOn: loan.closedOn)
        self.finalPrepayment = rows.last(where: { $0.balanceAfter <= 0.5 })?.amount
        self.outstanding = flow?.remaining ?? 0
    }
}

// MARK: - Scene: home (left) pays the bank (right)

/// "I pay the bank from my home": the home fills with the repaid share, the bank empties, coins travel along the
/// route home -> bank. Drawn in a 560 x 220 box; SF Symbols for the two buildings.
struct LoanHomeBankScene: View {
    let pct: Double
    let coins: Int
    let duration: Double
    let closed: Bool

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private let p0 = CGPoint(x: 150, y: 150)
    private let c1 = CGPoint(x: 230, y: 40)
    private let c2 = CGPoint(x: 330, y: 40)
    private let p3 = CGPoint(x: 410, y: 150)
    private let homeRect = CGRect(x: 25, y: 62, width: 120, height: 112)
    private let bankRect = CGRect(x: 415, y: 62, width: 120, height: 112)

    private var animated: Bool { !reduceMotion && !closed }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: !animated)) { timeline in
            Canvas { context, size in
                drawScene(&context, size: size, time: timeline.date.timeIntervalSinceReferenceDate)
            }
        }
        .aspectRatio(560.0 / 220.0, contentMode: .fit)
        .accessibilityHidden(true)
    }

    private func routePoint(_ t: CGFloat) -> CGPoint {
        let u: CGFloat = 1 - t
        let a: CGFloat = u * u * u
        let b: CGFloat = 3 * u * u * t
        let c: CGFloat = 3 * u * t * t
        let d: CGFloat = t * t * t
        let x: CGFloat = a * p0.x + b * c1.x + c * c2.x + d * p3.x
        let y: CGFloat = a * p0.y + b * c1.y + c * c2.y + d * p3.y
        return CGPoint(x: x, y: y)
    }

    private func routePath() -> Path {
        var path = Path()
        path.move(to: p0)
        path.addCurve(to: p3, control1: c1, control2: c2)
        return path
    }

    private func drawScene(_ context: inout GraphicsContext, size: CGSize, time: Double) {
        let scale: CGFloat = size.width / 560
        var ctx = context
        ctx.scaleBy(x: scale, y: scale)

        let fraction = CGFloat(max(0, min(1, pct)))
        let owed = CGFloat(closed ? 0 : max(0, min(1, 1 - pct)))

        // Route: dashed track, then the repaid part drawn solid from the home towards the bank.
        let route = routePath()
        if closed {
            ctx.stroke(route, with: .color(Theme.brand), style: StrokeStyle(lineWidth: 5, lineCap: .round))
        } else {
            let phase: CGFloat = animated ? CGFloat(-time * 18) : 0
            ctx.stroke(
                route,
                with: .color(Theme.line),
                style: StrokeStyle(lineWidth: 3, lineCap: .round, dash: [6, 8], dashPhase: phase)
            )
            if fraction > 0 {
                ctx.stroke(
                    route.trimmedPath(from: 0, to: fraction),
                    with: .color(Theme.brand),
                    style: StrokeStyle(lineWidth: 5, lineCap: .round)
                )
            }
        }

        // Arrowhead into the bank, so the direction never depends on motion.
        var arrow = Path()
        arrow.move(to: CGPoint(x: p3.x + 2, y: p3.y + 3))
        arrow.addLine(to: CGPoint(x: p3.x - 12, y: p3.y - 4))
        arrow.addLine(to: CGPoint(x: p3.x - 3, y: p3.y - 14))
        arrow.closeSubpath()
        ctx.fill(arrow, with: .color(fraction >= 1 || closed ? Theme.brandDeep : Theme.textMuted))

        // Home: owned share fills from the floor.
        drawSymbol(&ctx, name: "house.fill", rect: homeRect, trackColor: Theme.textMuted.opacity(0.35), fillColor: Theme.brand, fillFraction: fraction)
        // Bank: what is still owed.
        drawSymbol(&ctx, name: "building.columns.fill", rect: bankRect, trackColor: Theme.textMuted.opacity(0.35), fillColor: Theme.warning, fillFraction: owed)

        // Debt stack under the bank: one capsule per sixth still owed.
        let visibleBars = closed ? 0 : Int((owed * 6).rounded(.up))
        for index in 0..<6 {
            let bar = CGRect(x: 420 + CGFloat(index) * 18.5, y: 190, width: 15, height: 10)
            let shape = Path(roundedRect: bar, cornerRadius: 3)
            if index < visibleBars {
                ctx.fill(shape, with: .color(Theme.warning.opacity(0.35)))
                ctx.stroke(shape, with: .color(Theme.warning), style: StrokeStyle(lineWidth: 1.5, dash: [3, 2]))
            } else {
                ctx.stroke(shape, with: .color(Theme.line), style: StrokeStyle(lineWidth: 1))
            }
        }

        // Coins travel home -> bank while the loan is active.
        if animated && coins > 0 && duration > 0 {
            for index in 0..<coins {
                let offset = Double(index) / Double(coins)
                let progress = (time / duration + offset).truncatingRemainder(dividingBy: 1)
                let point = routePoint(CGFloat(progress))
                let fade = sin(progress * Double.pi)
                let coin = Path(ellipseIn: CGRect(x: point.x - 7, y: point.y - 7, width: 14, height: 14))
                ctx.fill(coin, with: .color(Theme.warning.opacity(fade)))
                ctx.stroke(coin, with: .color(Theme.textPrimary.opacity(0.25 * fade)), style: StrokeStyle(lineWidth: 1.5))
            }
        }

        // Closed: the key badge sits on the home.
        if closed {
            let badge = ctx.resolve(Image(systemName: "checkmark.seal.fill").renderingMode(.template))
            var tinted = badge
            tinted.shading = .color(Theme.success)
            ctx.draw(tinted, in: CGRect(x: 66, y: 22, width: 38, height: 38))
        }
    }

    private func drawSymbol(_ ctx: inout GraphicsContext, name: String, rect: CGRect, trackColor: Color, fillColor: Color, fillFraction: CGFloat) {
        let base = ctx.resolve(Image(systemName: name).renderingMode(.template))
        var track = base
        track.shading = .color(trackColor)
        ctx.draw(track, in: rect)

        guard fillFraction > 0 else { return }
        var layer = ctx
        let height = rect.height * fillFraction
        layer.clip(to: Path(CGRect(x: rect.minX - 6, y: rect.maxY - height, width: rect.width + 12, height: height + 6)))
        var filled = base
        filled.shading = .color(fillColor)
        layer.draw(filled, in: rect)
    }
}

/// One-shot confetti from the home roof (decoration only; never shown with Reduce Motion).
struct LoanConfetti: View {
    let onFinished: () -> Void

    @State private var start = Date()

    private let colors: [Color] = [Theme.brand, Theme.brandDeep, Theme.success, Theme.warning]
    private let total = 16
    private let lifetime: Double = 1.8

    var body: some View {
        TimelineView(.animation) { timeline in
            Canvas { context, size in
                let elapsed = timeline.date.timeIntervalSince(start)
                guard elapsed >= 0, elapsed <= lifetime else { return }
                let t = elapsed / lifetime
                let origin = CGPoint(x: size.width * 0.15, y: size.height * 0.3)
                for index in 0..<total {
                    let angle = (Double(index) / Double(total)) * Double.pi * 2
                    let speed: Double = 90 + Double((index * 37) % 60)
                    let dx = cos(angle) * speed * t
                    let dy = sin(angle) * speed * t + 140 * t * t
                    let rect = CGRect(x: origin.x + dx - 3, y: origin.y + dy - 5, width: 6, height: 10)
                    var piece = Path(roundedRect: rect, cornerRadius: 2)
                    let rotation = CGAffineTransform(translationX: rect.midX, y: rect.midY)
                        .rotated(by: CGFloat(angle + t * 6))
                        .translatedBy(x: -rect.midX, y: -rect.midY)
                    piece = piece.applying(rotation)
                    context.fill(piece, with: .color(colors[index % colors.count].opacity(1 - t)))
                }
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
        .task {
            start = Date()
            try? await Task.sleep(nanoseconds: 2_000_000_000)
            onFinished()
        }
    }
}

// MARK: - Hero

struct LoanHeroCard: View {
    let snapshot: LoanSnapshot
    let formatter: CurrencyFormatter
    let celebrate: Bool
    let onCelebrated: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var showConfetti = false

    private var amountFormatter: CurrencyFormatter { formatter.withFractionDigits(0) }

    private var closedSubtitle: String {
        let month = ScreenDates.monthText(shortKey: snapshot.closedMonth)
        if let amount = snapshot.finalPrepayment, amount > 0 {
            return trf("loans.paidOffSub", month, formatter.string(from: amount))
        }
        return trf("loans.paidOffSubPlain", month)
    }

    private var ariaText: String {
        if snapshot.isClosed {
            let total = (snapshot.flow?.paid ?? 0)
            return trf("loans.flowAriaClosed", formatter.string(from: total))
        }
        return trf("loans.flowAriaActive", snapshot.repaidPercent, formatter.string(from: snapshot.outstanding))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.md) {
            if snapshot.isClosed {
                VStack(alignment: .leading, spacing: Spacing.xs) {
                    Text(tr("loans.paidOffTitle"))
                        .font(Typo.title)
                        .foregroundStyle(Theme.textPrimary)
                        .accessibilityAddTraits(.isHeader)
                    Text(closedSubtitle)
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                }
            } else {
                VStack(alignment: .leading, spacing: Spacing.xs) {
                    Text(trf("loans.repaidPct", snapshot.repaidPercent))
                        .font(Typo.heroValue)
                        .foregroundStyle(Theme.textPrimary)
                        .minimumScaleFactor(0.6)
                        .lineLimit(1)
                        .accessibilityAddTraits(.isHeader)
                    if let end = snapshot.flow?.endLabel, !end.isEmpty {
                        Text(trf("loans.endsOn", ScreenDates.monthText(shortKey: end)))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                    }
                }
            }

            ZStack(alignment: .top) {
                LoanHomeBankScene(
                    pct: snapshot.params.pct,
                    coins: snapshot.params.coins,
                    duration: snapshot.params.dur,
                    closed: snapshot.isClosed
                )
                if showConfetti && !reduceMotion {
                    LoanConfetti {
                        showConfetti = false
                    }
                }
                Chip(
                    text: snapshot.isClosed
                        ? tr("loans.fullyPaid")
                        : trf("loans.payPerMonth", formatter.withFractionDigits(0).string(from: snapshot.flow?.emi ?? snapshot.summary.emi)),
                    systemImage: snapshot.isClosed ? "checkmark.circle.fill" : "arrow.right",
                    tone: snapshot.isClosed ? Theme.success : Theme.brand
                )
                .padding(.top, 2)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(ariaText))

            HStack(alignment: .top, spacing: Spacing.md) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(snapshot.name)
                        .font(Typo.caption.weight(.semibold))
                        .foregroundStyle(Theme.textPrimary)
                        .lineLimit(2)
                    Text(trf("loans.flowOwn", snapshot.repaidPercent))
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(tr("loans.bank"))
                        .font(Typo.caption.weight(.semibold))
                        .foregroundStyle(Theme.textPrimary)
                    Text(snapshot.isClosed
                        ? tr("loans.flowOwedNone")
                        : trf("loans.flowOwed", formatter.string(from: snapshot.outstanding)))
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                        .multilineTextAlignment(.trailing)
                }
                .frame(maxWidth: .infinity, alignment: .trailing)
            }
        }
        .glassCard()
        .task {
            guard snapshot.isClosed, celebrate else { return }
            if !reduceMotion {
                try? await Task.sleep(nanoseconds: 700_000_000)
                showConfetti = true
            }
            // The key is written even with Reduce Motion, so the burst never replays.
            onCelebrated()
        }
    }
}

// MARK: - Property and loan

struct SplitRing: View {
    let loanShare: Double
    let centreCaption: String

    var body: some View {
        let share = max(0, min(1, loanShare))
        ZStack {
            Circle().stroke(Theme.line, lineWidth: 12)
            Circle()
                .trim(from: 0, to: CGFloat(share))
                .stroke(Theme.brand, style: StrokeStyle(lineWidth: 12, lineCap: .butt))
                .rotationEffect(.degrees(-90))
            Circle()
                .trim(from: CGFloat(share), to: 1)
                .stroke(Theme.warning, style: StrokeStyle(lineWidth: 12, lineCap: .butt, dash: [3, 3]))
                .rotationEffect(.degrees(-90))
            VStack(spacing: 0) {
                Text(share, format: .percent.precision(.fractionLength(0)))
                    .font(.system(.title3, design: .rounded).weight(.bold))
                    .foregroundStyle(Theme.textPrimary)
                Text(centreCaption)
                    .font(.caption2)
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            .padding(Spacing.md)
        }
        .frame(width: 104, height: 104)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(centreCaption))
        .accessibilityValue(Text(share, format: .percent.precision(.fractionLength(0))))
    }
}

struct LoanSummaryCard: View {
    let snapshot: LoanSnapshot
    let formatter: CurrencyFormatter
    let onEdit: () -> Void
    let onViewPrepayments: () -> Void

    private var s: LoanSummaryData { snapshot.summary }

    private func tenureText(_ months: Int) -> String {
        trf("loans.tenureValue", months / 12, months % 12)
    }

    private var tenureLine: String {
        if s.actualMonths > 0 && s.actualMonths != s.tenureMonths {
            return trf("loans.tenureEnded", tenureText(s.tenureMonths), tenureText(s.actualMonths))
        }
        return tenureText(s.tenureMonths)
    }

    private var rateText: String {
        s.rate.formatted(.percent.precision(.fractionLength(0...2)))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.md) {
            ScreenSectionTitle(tr("loans.propertyLoanTitle"))

            groupHeader(icon: "building.columns.fill", title: tr("loans.groupLoan"))
            VStack(spacing: 0) {
                FactRow(label: tr("loans.factLoanAmount"), value: formatter.string(from: s.loanAmount))
                Divider()
                FactRow(label: tr("loans.factRate"), value: rateText)
                Divider()
                FactRow(label: tr("loans.factTenure"), value: tenureLine)
                Divider()
                FactRow(label: tr("loans.factEmi"), value: formatter.withFractionDigits(2).string(from: s.emi))
                Divider()
                FactRow(label: tr("loans.factStarted"), value: ScreenDates.monthText(shortKey: s.startMonth))
                Divider()
                FactRow(
                    label: snapshot.isClosed ? tr("loans.factClosedOn") : tr("loans.factEndsOn"),
                    value: ScreenDates.monthText(shortKey: snapshot.isClosed ? snapshot.closedMonth : s.endMonth)
                )
                Divider()
                FactRow(label: tr("loans.factInterest"), value: formatter.string(from: s.interestTotal))
                if s.prepayTotal > 0 {
                    Divider()
                    HStack {
                        FactRow(label: tr("loans.factPrepay"), value: formatter.string(from: s.prepayTotal))
                        Button(tr("loans.view")) { onViewPrepayments() }
                            .font(Typo.caption.weight(.semibold))
                            .frame(minWidth: 44, minHeight: 44)
                    }
                }
                Divider()
                FactRow(label: tr("loans.factOutstanding"), value: formatter.string(from: snapshot.outstanding))
            }

            if s.propertyCost > 0 {
                groupHeader(icon: "house.fill", title: tr("loans.groupProperty"))
                HStack(alignment: .center, spacing: Spacing.lg) {
                    SplitRing(loanShare: s.loanShare, centreCaption: tr("loans.fromLoan"))
                    VStack(alignment: .leading, spacing: Spacing.sm) {
                        legendRow(
                            symbol: "square.fill",
                            tint: Theme.brand,
                            text: tr("loans.principal"),
                            amount: formatter.string(from: s.loanAmount)
                        )
                        legendRow(
                            symbol: "square.dashed",
                            tint: Theme.warning,
                            text: tr("loans.ownHatched"),
                            amount: formatter.string(from: s.ownMoney)
                        )
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                VStack(spacing: 0) {
                    FactRow(label: tr("loans.factPropertyCost"), value: formatter.string(from: s.propertyCost))
                    Divider()
                    FactRow(label: tr("loans.factOwnMoney"), value: formatter.string(from: s.ownMoney))
                    Divider()
                    FactRow(
                        label: tr("loans.factShare"),
                        value: trf("loans.factShareValue", Int((s.loanShare * 100).rounded()), Int(((1 - s.loanShare) * 100).rounded()))
                    )
                    if s.extraCosts > 0 {
                        Divider()
                        FactRow(label: tr("loans.factExtra"), value: formatter.string(from: s.extraCosts))
                    }
                }
            }

            if !snapshot.isClosed {
                Button(tr("loans.editLoan"), action: onEdit)
                    .buttonStyle(.secondary)
            }
        }
        .glassCard()
    }

    private func groupHeader(icon: String, title: String) -> some View {
        HStack(spacing: Spacing.sm) {
            Image(systemName: icon)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(Theme.onAccent)
                .frame(width: 28, height: 28)
                .background(Theme.brandGradient, in: RoundedRectangle(cornerRadius: Radius.sm, style: .continuous))
                .accessibilityHidden(true)
            Text(title)
                .font(Typo.headline)
                .foregroundStyle(Theme.textPrimary)
                .accessibilityAddTraits(.isHeader)
            Rectangle().fill(Theme.line).frame(height: 1)
        }
    }

    private func legendRow(symbol: String, tint: Color, text: String, amount: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Spacing.xs) {
            Image(systemName: symbol)
                .font(.caption2)
                .foregroundStyle(tint)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 0) {
                Text(text)
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
                Text(amount)
                    .font(Typo.caption.weight(.semibold))
                    .foregroundStyle(Theme.textPrimary)
                    .monospacedDigit()
            }
        }
    }
}

// MARK: - "How each payment changed"

struct LoanSplitChartCard: View {
    let snapshot: LoanSnapshot
    let formatter: CurrencyFormatter
    let onViewPrepayments: () -> Void

    @State private var selected: Int?

    private struct Band: Identifiable {
        let id: String
        let index: Int
        let kind: String
        let value: Double
    }

    private struct Pin: Identifiable {
        let id: Int
        let index: Int
        let made: Bool
    }

    private var principalName: String { tr("loans.principal") }
    private var interestName: String { tr("loans.interest") }
    private var prepayName: String { tr("loans.prepayment") }

    private var hasPrepay: Bool {
        snapshot.series.contains(where: { $0.prepay > 0 })
    }

    private var bands: [Band] {
        var out: [Band] = []
        for (index, point) in snapshot.series.enumerated() {
            out.append(Band(id: "p\(index)", index: index, kind: principalName, value: point.principal))
            out.append(Band(id: "i\(index)", index: index, kind: interestName, value: point.interest))
            if hasPrepay {
                out.append(Band(id: "x\(index)", index: index, kind: prepayName, value: point.prepay))
            }
        }
        return out
    }

    private var pins: [Pin] {
        snapshot.markers.enumerated().map { Pin(id: $0.offset, index: $0.element.seriesIndex, made: $0.element.status == .made) }
    }

    private var activeIndex: Int {
        let last = max(0, snapshot.series.count - 1)
        guard let selected else { return last }
        return max(0, min(last, selected))
    }

    private var xTicks: [Int] {
        let count = snapshot.series.count
        guard count > 0 else { return [] }
        let step = count > 8 ? 2 : 1
        var ticks: [Int] = []
        var i = 0
        while i < count {
            ticks.append(i)
            i += step
        }
        if let last = ticks.last, last != count - 1, count - 1 - last >= 2 { ticks.append(count - 1) }
        return ticks
    }

    private var readout: String {
        guard snapshot.series.indices.contains(activeIndex) else { return "" }
        let point = snapshot.series[activeIndex]
        var text = trf("loans.splitReadout", point.label, formatter.string(from: point.principal), formatter.string(from: point.interest))
        if point.prepay > 0 {
            text += trf("loans.splitReadoutPrepay", formatter.string(from: point.prepay))
        }
        let here = snapshot.markers.filter { $0.seriesIndex == activeIndex }
        for marker in here {
            let status = marker.status == .made ? tr("loans.pinMade") : tr("loans.pinPlanned")
            text += trf("loans.pinReadout", status, ScreenDates.monthText(shortKey: marker.month), formatter.string(from: marker.amount))
        }
        return text
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            ScreenSectionTitle(tr("loans.splitTitle"))
            Text(trf("loans.splitHeadline", snapshot.principalShare, snapshot.interestShare))
                .font(Typo.caption)
                .foregroundStyle(Theme.textSecondary)

            chart
                .frame(height: 200)

            legend

            Text(readout)
                .font(Typo.caption)
                .foregroundStyle(Theme.textPrimary)
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityAddTraits(.updatesFrequently)

            if !snapshot.markers.isEmpty {
                markerChips
                Button(tr("loans.viewPrepay"), action: onViewPrepayments)
                    .font(Typo.caption.weight(.semibold))
                    .frame(minHeight: 44)
            }

            if snapshot.summary.monthsSaved > 0 {
                Text(trf("loans.splitSaved", formatter.string(from: snapshot.summary.interestSaved), snapshot.summary.monthsSaved))
                    .font(Typo.caption)
                    .foregroundStyle(Theme.accentText)
            }
        }
        .glassCard()
    }

    private var chart: some View {
        Chart {
            ForEach(bands) { band in
                AreaMark(
                    x: .value("Period", band.index),
                    y: .value("Amount", band.value),
                    stacking: .normalized
                )
                .foregroundStyle(by: .value("Kind", band.kind))
                .interpolationMethod(.monotone)
            }
            ForEach(pins) { pin in
                RuleMark(x: .value("Period", pin.index))
                    .lineStyle(StrokeStyle(lineWidth: 1.5, dash: pin.made ? [] : [4, 3]))
                    .foregroundStyle(Theme.textPrimary.opacity(0.6))
                    .annotation(position: .top, alignment: .center, spacing: 2) {
                        Image(systemName: pin.made ? "flag.fill" : "flag")
                            .font(.caption2)
                            .foregroundStyle(Theme.success)
                    }
            }
            if selected != nil {
                RuleMark(x: .value("Period", activeIndex))
                    .lineStyle(StrokeStyle(lineWidth: 1))
                    .foregroundStyle(Theme.textSecondary)
            }
        }
        .chartForegroundStyleScale([
            principalName: Theme.brand,
            interestName: Theme.warning,
            prepayName: Theme.success,
        ])
        .chartLegend(.hidden)
        .chartXSelection(value: $selected)
        .chartYAxis {
            AxisMarks(values: [0.0, 0.5, 1.0]) { value in
                AxisGridLine()
                AxisValueLabel {
                    if let fraction = value.as(Double.self) {
                        Text("\(Int((fraction * 100).rounded()))%")
                    }
                }
            }
        }
        .chartXAxis {
            AxisMarks(values: xTicks) { value in
                AxisValueLabel {
                    if let index = value.as(Int.self), snapshot.series.indices.contains(index) {
                        Text(snapshot.series[index].label)
                    }
                }
            }
        }
        .accessibilityLabel(Text(tr("loans.splitTitle")))
        .accessibilityValue(Text(readout))
    }

    private var legend: some View {
        HStack(spacing: Spacing.md) {
            legendItem(color: Theme.brand, symbol: "square.fill", text: principalName)
            legendItem(color: Theme.warning, symbol: "square.fill", text: interestName)
            if hasPrepay {
                legendItem(color: Theme.success, symbol: "square.fill", text: prepayName)
            }
            if snapshot.markers.contains(where: { $0.status == .made }) {
                legendItem(color: Theme.success, symbol: "flag.fill", text: tr("loans.pinMade"))
            }
            if snapshot.markers.contains(where: { $0.status == .planned }) {
                legendItem(color: Theme.success, symbol: "flag", text: tr("loans.pinPlanned"))
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func legendItem(color: Color, symbol: String, text: String) -> some View {
        HStack(spacing: 4) {
            Image(systemName: symbol)
                .font(.caption2)
                .foregroundStyle(color)
                .accessibilityHidden(true)
            Text(text)
                .font(.caption2)
                .foregroundStyle(Theme.textSecondary)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
    }

    private var markerChips: some View {
        let shown = Array(snapshot.markers.prefix(4))
        let extra = snapshot.markers.count - shown.count
        return ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Spacing.sm) {
                ForEach(Array(shown.enumerated()), id: \.offset) { _, marker in
                    Button {
                        selected = marker.seriesIndex
                    } label: {
                        Chip(
                            text: "\(ScreenDates.monthText(shortKey: marker.month)) \(formatter.string(from: marker.amount))",
                            systemImage: marker.status == .made ? "flag.fill" : "flag",
                            tone: Theme.success
                        )
                        .frame(minHeight: 44)
                    }
                    .buttonStyle(.plain)
                }
                if extra > 0 {
                    Button(action: onViewPrepayments) {
                        Chip(text: "+\(extra)", systemImage: nil, tone: Theme.brand)
                            .frame(minHeight: 44)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }
}
