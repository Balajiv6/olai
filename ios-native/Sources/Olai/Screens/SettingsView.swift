import SwiftUI
import UniformTypeIdentifiers
import OlaiCore

/// Wraps backup JSON for the system file exporter.
struct BackupDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }

    var data: Data

    init(data: Data) {
        self.data = data
    }

    init(configuration: ReadConfiguration) throws {
        guard let contents = configuration.file.regularFileContents else {
            throw CocoaError(.fileReadCorruptFile)
        }
        data = contents
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}

private struct AlertMessage: Identifiable {
    let id = UUID()
    let title: String
    let body: String
}

@MainActor
struct SettingsView: View {
    @Environment(AppStore.self) private var store
    @Environment(LockManager.self) private var lock

    @State private var showImporter = false
    @State private var pendingImportURL: URL?
    @State private var showExporter = false
    @State private var exportDocument = BackupDocument(data: Data())
    @State private var message: AlertMessage?

    @State private var showPinSetup = false
    @State private var showPinConfirmForDisable = false
    @State private var showPinConfirmForChange = false
    @State private var showPinConfirmForExport = false
    /// Set once the PIN was confirmed for an export; the exporter opens after the confirm sheet is gone.
    @State private var exportAfterConfirm = false
    @State private var excludeSensitive = false
    /// Set when the current PIN was confirmed; the new-PIN sheet opens once the confirm sheet is gone.
    @State private var openPinSetupAfterConfirm = false
    @State private var showResetConfirm = false
    /// Debounced save of inline settings edits (bindings write `store.data.settings` directly).
    @State private var pendingSave: Task<Void, Never>?

    var body: some View {
        @Bindable var store = store

        NavigationStack {
            Form {
                AppearanceSection()
                profileSection(store: $store.data.settings)
                currencySection(settings: $store.data.settings)
                PlannerFitnessSettingsSections()
                backupSection
                securitySection
                privacySection
                aboutSection
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle("More")
            .navigationBarTitleDisplayMode(.large)
            .onChange(of: store.data.settings) { _, _ in
                // Edits arrive per keystroke; save once they settle instead of on every change.
                pendingSave?.cancel()
                pendingSave = Task {
                    try? await Task.sleep(for: .milliseconds(500))
                    guard !Task.isCancelled else { return }
                    store.save()
                    pendingSave = nil
                }
            }
            .onDisappear {
                // Flush an edit that was still waiting.
                if let waiting = pendingSave {
                    waiting.cancel()
                    pendingSave = nil
                    store.save()
                }
            }
            .fileImporter(isPresented: $showImporter, allowedContentTypes: [.json]) { result in
                switch result {
                case .success(let url):
                    pendingImportURL = url
                case .failure(let error):
                    message = AlertMessage(title: "Import failed", body: error.localizedDescription)
                }
            }
            .fileExporter(
                isPresented: $showExporter,
                document: exportDocument,
                contentType: .json,
                defaultFilename: BackupExporter.suggestedFileName().replacingOccurrences(of: ".json", with: "")
            ) { result in
                if case .failure(let error) = result {
                    message = AlertMessage(title: "Export failed", body: error.localizedDescription)
                }
            }
            .confirmationDialog(
                "Replace all data?",
                isPresented: Binding(get: { pendingImportURL != nil }, set: { if !$0 { pendingImportURL = nil } }),
                titleVisibility: .visible
            ) {
                Button("Replace with backup", role: .destructive) { performImport() }
                Button("Cancel", role: .cancel) { pendingImportURL = nil }
            } message: {
                Text("Importing replaces everything currently stored in this app with the contents of the backup file.")
            }
            .confirmationDialog("Erase all data?", isPresented: $showResetConfirm, titleVisibility: .visible) {
                Button("Erase everything", role: .destructive) {
                    store.resetAllData()
                    Haptics.warning()
                }
            } message: {
                Text("This removes all expenses, goals, loans and settings from this device. Export a backup first if you might need them.")
            }
            .alert(
                message?.title ?? "",
                isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } }),
                presenting: message
            ) { _ in
                Button("OK", role: .cancel) {}
            } message: { item in
                Text(item.body)
            }
            .sheet(isPresented: $showPinSetup) {
                PinSetupSheet().ppSheet(detents: [.large])
            }
            .sheet(isPresented: $showPinConfirmForChange, onDismiss: {
                if openPinSetupAfterConfirm {
                    openPinSetupAfterConfirm = false
                    showPinSetup = true
                }
            }) {
                PinConfirmSheet(title: "Change PIN") { _ in
                    openPinSetupAfterConfirm = true
                }
                .ppSheet(detents: [.large])
            }
            .sheet(isPresented: $showPinConfirmForExport, onDismiss: {
                if exportAfterConfirm {
                    exportAfterConfirm = false
                    performExport()
                }
            }) {
                PinConfirmSheet(title: "Export backup") { _ in
                    exportAfterConfirm = true
                }
                .ppSheet(detents: [.large])
            }
            .sheet(isPresented: $showPinConfirmForDisable) {
                PinConfirmSheet(title: "Turn off app lock") { confirmedPIN in
                    _ = lock.disableLock(currentPIN: confirmedPIN)
                }
                .ppSheet(detents: [.large])
            }
        }
        .glassTabBar()
    }

    // MARK: Profile

    private func profileSection(store settings: Binding<AppSettings>) -> some View {
        Section("Profile") {
            TextField("Name", text: textBinding(settings.userName))
                .textContentType(.name)
            TextField("Nickname", text: textBinding(settings.nickname))
        }
    }

    // MARK: Regions and currency

    private func currencySection(settings: Binding<AppSettings>) -> some View {
        let base = settings.wrappedValue.resolvedBaseCurrency
        let secondary = settings.wrappedValue.resolvedSecondaryCurrency

        return Section {
            TextField("Base currency code", text: textBinding(settings.baseCurrencyCode, transform: { $0.uppercased() }))
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()
            TextField("Secondary currency code (optional)", text: textBinding(settings.secondaryCurrencyCode, transform: { $0.uppercased() }))
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()

            if let secondary {
                HStack {
                    Text("1 \(base) =")
                    TextField("Rate", value: settings.eurToInrRate, format: .number)
                        .keyboardType(.decimalPad)
                        .multilineTextAlignment(.trailing)
                    Text(secondary)
                }
                .accessibilityElement(children: .combine)
            }

            ForEach(settings.wrappedValue.regions.indices, id: \.self) { index in
                TextField(index == 0 ? "Region 1 name" : "Region 2 name", text: settings.regions[index].name)
            }
            if settings.wrappedValue.regions.count < 2 {
                Button {
                    settings.wrappedValue.regions.append(
                        Region(id: "region\(settings.wrappedValue.regions.count + 1)", name: "")
                    )
                } label: {
                    Label("Add region", systemImage: "plus.circle")
                }
            }
        } header: {
            Text("Regions and currency")
        } footer: {
            Text("The rate converts the base currency into the secondary one: secondary amount = base amount x rate.")
        }
    }

    // MARK: Backup

    private var backupSection: some View {
        Section {
            Button {
                showImporter = true
            } label: {
                Label("Import backup (JSON)", systemImage: "square.and.arrow.down")
            }
            Toggle("Leave out credentials and personal documents", isOn: $excludeSensitive)
            Button {
                exportBackup()
            } label: {
                Label("Export backup (JSON)", systemImage: "square.and.arrow.up")
            }
        } header: {
            Text("Backup")
        } footer: {
            Text("Works with the file from Profile > Export My Data in the web app. The backup is a plain, unencrypted file: unless you leave out credentials and personal documents, it contains everything you stored in readable text. Where you save or share it is your responsibility. Keep it somewhere safe.")
        }
    }

    // MARK: Security

    private var securitySection: some View {
        Section {
            Toggle("App lock", isOn: Binding(
                get: { lock.isLockEnabled },
                set: { wantsLock in
                    if wantsLock {
                        showPinSetup = true
                    } else {
                        showPinConfirmForDisable = true
                    }
                }
            ))

            if lock.isLockEnabled {
                Button("Change PIN") { showPinConfirmForChange = true }

                if lock.biometricsAvailable {
                    Toggle("Unlock with \(lock.biometryName)", isOn: Binding(
                        get: { lock.biometricsEnabled },
                        set: { lock.setBiometricsEnabled($0) }
                    ))
                }
            }
        } header: {
            Text("Security")
        } footer: {
            Text("The PIN is stored only as a salted hash in the device Keychain. There is no reset code: if you forget it, erase the app data and import a backup.")
        }
    }

    // MARK: Privacy

    private var privacySection: some View {
        Section {
            Label("All data stays on this device.", systemImage: "iphone")
            Label("No accounts, analytics or advertising.", systemImage: "eye.slash")
            Label("The app switcher preview is hidden while the lock is on.", systemImage: "lock.rectangle.stack")
            Label("Dictation uses on-device speech recognition when your iPhone supports it. When it does not, Apple's speech service processes the audio.", systemImage: "mic")
            Label("Exported backups are plain files. You are responsible for where you save or share them.", systemImage: "doc.text")
            Button("Erase all data", role: .destructive) { showResetConfirm = true }
        } header: {
            Text("Privacy")
        }
    }

    private var aboutSection: some View {
        Section("About") {
            LabeledContent("Version", value: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "-")
        }
    }

    // MARK: Actions

    /// With the app lock on, an export needs the PIN (or Face ID) again, so someone holding an unlocked
    /// phone cannot copy the data out.
    private func exportBackup() {
        guard lock.isLockEnabled else {
            performExport()
            return
        }
        Task {
            if await lock.confirmWithBiometrics(reason: "Confirm to export your backup") {
                performExport()
            } else {
                showPinConfirmForExport = true
            }
        }
    }

    private func performExport() {
        do {
            exportDocument = BackupDocument(data: try store.exportBackupData(excludingSensitive: excludeSensitive))
            showExporter = true
        } catch {
            message = AlertMessage(title: "Export failed", body: error.localizedDescription)
        }
    }

    private func performImport() {
        guard let url = pendingImportURL else { return }
        pendingImportURL = nil
        do {
            let warnings = try store.importBackup(from: url)
            Haptics.success()
            let body = warnings.isEmpty
                ? "Your data was imported."
                : warnings.joined(separator: "\n")
            message = AlertMessage(title: "Backup imported", body: body)
        } catch {
            Haptics.error()
            message = AlertMessage(title: "Import failed", body: error.localizedDescription)
        }
    }

    /// Edits an optional string as plain text; an empty field becomes nil.
    private func textBinding(_ binding: Binding<String?>, transform: @escaping (String) -> String = { $0 }) -> Binding<String> {
        Binding(
            get: { binding.wrappedValue ?? "" },
            set: { newValue in
                let cleaned = transform(newValue)
                binding.wrappedValue = cleaned.isEmpty ? nil : cleaned
            }
        )
    }
}
