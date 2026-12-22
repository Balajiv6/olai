import SwiftUI
import UIKit
import OlaiCore

/// Pure helper: sentence -> draft, shared by the sheet and its tests.
enum DictationParsing {
    static func parse(_ text: String, now: Date, hint: VoiceKind?, forced: VoiceKind?, regionNames: [String]) -> VoiceDraft {
        let language = Locale.current.language.languageCode?.identifier
        return VoiceParser.parse(
            text,
            now: LocalDateTime(date: now),
            options: VoiceOptions(locale: language, hint: hint, regionNames: regionNames, forceKind: forced)
        )
    }

    static func formDraft(_ draft: VoiceDraft, now: Date, noteCategory: String) -> VoiceFormDraft {
        VoiceDraftBuilder.draft(
            from: draft,
            today: LocalDate(date: now),
            now: now,
            taskHasDue: true,
            noteCategory: noteCategory
        )
    }
}

/// Planner "Dictate": speak or type one sentence, see what was understood, confirm before anything is saved.
struct DictateSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    let hint: VoiceKind?
    let onAdd: (VoiceFormDraft) -> Void
    let onEdit: (VoiceFormDraft) -> Void

    @State private var speech = SpeechDictation()
    @State private var text = ""
    @State private var forced: VoiceKind?
    @FocusState private var typing: Bool

    private var trimmed: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var parsed: VoiceDraft? {
        guard !trimmed.isEmpty else { return nil }
        return DictationParsing.parse(
            trimmed,
            now: Date(),
            hint: hint,
            forced: forced,
            regionNames: store.settings.regions.map { $0.name }
        )
    }

    private var statusText: String {
        switch speech.state {
        case .idle: return tr("planner.dictateIdle")
        case .requesting: return tr("planner.dictateRequesting")
        case .listening: return tr("planner.dictateListening")
        case .denied: return tr("planner.dictateDenied")
        case .unavailable: return tr("planner.dictateUnavailable")
        }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: Spacing.lg) {
                    micBlock
                    inputBlock
                    if let draft = parsed {
                        confirmBlock(draft)
                    }
                }
                .padding(Spacing.lg)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(AppBackground())
            .navigationTitle(tr("planner.dictate"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                SheetCloseToolbar {
                    speech.stop()
                    dismiss()
                }
            }
            .onChange(of: speech.transcript) { _, newValue in
                if !newValue.isEmpty { text = newValue }
            }
            .onDisappear { speech.stop() }
        }
    }

    private var micBlock: some View {
        VStack(spacing: Spacing.sm) {
            Button {
                typing = false
                Haptics.tap()
                speech.toggle()
            } label: {
                Image(systemName: speech.isListening ? "stop.fill" : "mic.fill")
                    .font(.system(size: 34, weight: .semibold))
                    .foregroundStyle(Theme.onAccent)
                    .frame(width: 88, height: 88)
                    .background(Theme.brandGradient, in: Circle())
                    .overlay(Circle().strokeBorder(Color.white.opacity(0.3), lineWidth: 1))
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text(speech.isListening ? tr("planner.dictateStop") : tr("planner.dictateStart")))

            Text(statusText)
                .font(Typo.caption)
                .foregroundStyle(Theme.textSecondary)
                .multilineTextAlignment(.center)

            if speech.state == .denied {
                Button(tr("planner.openSettings")) {
                    if let url = URL(string: UIApplication.openSettingsURLString) {
                        openURL(url)
                    }
                }
                .font(Typo.caption.weight(.semibold))
                .frame(minHeight: 44)
            }
        }
        .frame(maxWidth: .infinity)
        .glassCard()
    }

    private var inputBlock: some View {
        VStack(alignment: .leading, spacing: Spacing.xs) {
            Text(tr("planner.dictateTypeHint"))
                .font(Typo.caption)
                .foregroundStyle(Theme.textSecondary)
            TextField(tr("planner.dictateExample"), text: $text, axis: .vertical)
                .lineLimit(2...5)
                .focused($typing)
                .padding(Spacing.md)
                .background(Theme.card.opacity(0.7), in: RoundedRectangle(cornerRadius: Radius.md, style: .continuous))
        }
    }

    private func kindName(_ kind: VoiceKind) -> String {
        switch kind {
        case .task: return tr("planner.kindTask")
        case .appointment: return tr("planner.kindAppointment")
        case .note: return tr("planner.kindNote")
        }
    }

    private func priorityName(_ priority: TodoPriority) -> String {
        switch priority {
        case .high: return tr("planner.priorityHigh")
        case .medium: return tr("planner.priorityMedium")
        case .low: return tr("planner.priorityLow")
        }
    }

    private func confirmBlock(_ draft: VoiceDraft) -> some View {
        VStack(alignment: .leading, spacing: Spacing.md) {
            ScreenSectionTitle(tr("planner.dictateUnderstood"))

            Picker(tr("planner.dictateKind"), selection: Binding<VoiceKind>(
                get: { forced ?? draft.kind },
                set: { forced = $0 }
            )) {
                Text(kindName(.task)).tag(VoiceKind.task)
                Text(kindName(.appointment)).tag(VoiceKind.appointment)
                Text(kindName(.note)).tag(VoiceKind.note)
            }
            .pickerStyle(.segmented)

            Text(draft.title.isEmpty ? trimmed : draft.title)
                .font(Typo.headline)
                .foregroundStyle(Theme.textPrimary)
                .frame(maxWidth: .infinity, alignment: .leading)

            LazyVGrid(columns: [GridItem(.adaptive(minimum: 110), spacing: 6, alignment: .leading)], alignment: .leading, spacing: 6) {
                if let date = draft.date {
                    Chip(text: ScreenDates.dayText(date), systemImage: "calendar", tone: Theme.brand)
                }
                if let time = draft.time {
                    Chip(text: ScreenDates.timeText(time), systemImage: "clock", tone: Theme.brand)
                }
                if let priority = draft.priority {
                    Chip(text: priorityName(priority), systemImage: "flag.fill", tone: Theme.warning)
                }
                if let place = draft.location, !place.isEmpty {
                    Chip(text: place, systemImage: "mappin.and.ellipse", tone: Theme.brandDeep)
                }
                if draft.remind {
                    Chip(text: tr("planner.remindMe"), systemImage: "bell.fill", tone: Theme.success)
                }
                if draft.confidence == .low {
                    Chip(text: tr("planner.checkThis"), systemImage: "exclamationmark.triangle.fill", tone: Theme.warning)
                }
            }

            HStack(spacing: Spacing.md) {
                Button(tr("planner.editFirst")) {
                    onEdit(form(draft))
                    speech.stop()
                    dismiss()
                }
                .buttonStyle(.secondary)
                Button(tr("planner.add")) {
                    Haptics.success()
                    onAdd(form(draft))
                    speech.stop()
                    dismiss()
                }
                .buttonStyle(.primary)
            }
        }
        .glassCard()
    }

    private func form(_ draft: VoiceDraft) -> VoiceFormDraft {
        DictationParsing.formDraft(draft, now: Date(), noteCategory: store.noteCategories.first ?? "General")
    }
}
