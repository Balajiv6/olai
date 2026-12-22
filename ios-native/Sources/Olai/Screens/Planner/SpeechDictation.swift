import Foundation
import Observation
import Speech
import AVFoundation

/// Live speech-to-text for the Planner "Dictate" sheet (SFSpeechRecognizer + AVAudioEngine).
/// Recognition stays on the device when the recogniser supports it. Permissions are asked only when the user
/// taps the microphone. Typing always works as a fallback.
@MainActor
@Observable
final class SpeechDictation {
    enum State: Equatable {
        case idle
        case requesting
        case listening
        case denied
        case unavailable
    }

    var state: State = .idle
    var transcript = ""

    @ObservationIgnored private var engine: AVAudioEngine?
    @ObservationIgnored private var request: SFSpeechAudioBufferRecognitionRequest?
    @ObservationIgnored private var task: SFSpeechRecognitionTask?
    private let recognizer: SFSpeechRecognizer?

    init(locale: Locale = .current) {
        recognizer = SFSpeechRecognizer(locale: locale) ?? SFSpeechRecognizer()
    }

    var isListening: Bool { state == .listening }

    func toggle() {
        if state == .listening {
            stop()
        } else {
            Task { await start() }
        }
    }

    func start() async {
        guard let recognizer, recognizer.isAvailable else {
            state = .unavailable
            return
        }
        state = .requesting
        let speechAllowed = await Self.requestSpeechAuthorization()
        guard speechAllowed else {
            state = .denied
            return
        }
        let micAllowed = await Self.requestMicrophone()
        guard micAllowed else {
            state = .denied
            return
        }
        do {
            try begin(recognizer)
        } catch {
            teardown()
            state = .unavailable
        }
    }

    func stop() {
        teardown()
        if state == .listening || state == .requesting {
            state = .idle
        }
    }

    // MARK: Session

    private func begin(_ recognizer: SFSpeechRecognizer) throws {
        teardown()
        transcript = ""

        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.record, mode: .measurement, options: [.duckOthers])
        try session.setActive(true, options: .notifyOthersOnDeactivation)

        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        if recognizer.supportsOnDeviceRecognition {
            request.requiresOnDeviceRecognition = true
        }
        self.request = request

        let engine = AVAudioEngine()
        let format = engine.inputNode.outputFormat(forBus: 0)
        Self.installTap(on: engine.inputNode, format: format, request: request)
        engine.prepare()
        try engine.start()
        self.engine = engine

        task = Self.startTask(recognizer: recognizer, request: request) { [weak self] text, finished in
            Task { @MainActor in
                self?.apply(text: text, finished: finished)
            }
        }
        state = .listening
    }

    private func apply(text: String?, finished: Bool) {
        if let text, !text.isEmpty {
            transcript = text
        }
        if finished {
            teardown()
            if state == .listening { state = .idle }
        }
    }

    private func teardown() {
        if let engine {
            engine.stop()
            engine.inputNode.removeTap(onBus: 0)
        }
        engine = nil
        request?.endAudio()
        request = nil
        task?.cancel()
        task = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    // MARK: Off-main-actor helpers (audio and recogniser callbacks run on their own queues)

    nonisolated private static func installTap(on input: AVAudioInputNode, format: AVAudioFormat, request: SFSpeechAudioBufferRecognitionRequest) {
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
            request.append(buffer)
        }
    }

    nonisolated private static func startTask(
        recognizer: SFSpeechRecognizer,
        request: SFSpeechAudioBufferRecognitionRequest,
        handler: @escaping @Sendable (String?, Bool) -> Void
    ) -> SFSpeechRecognitionTask {
        recognizer.recognitionTask(with: request) { result, error in
            let text = result?.bestTranscription.formattedString
            let finished = error != nil || (result?.isFinal ?? false)
            handler(text, finished)
        }
    }

    nonisolated private static func requestSpeechAuthorization() async -> Bool {
        await withCheckedContinuation { continuation in
            SFSpeechRecognizer.requestAuthorization { status in
                continuation.resume(returning: status == .authorized)
            }
        }
    }

    nonisolated private static func requestMicrophone() async -> Bool {
        await withCheckedContinuation { continuation in
            AVAudioApplication.requestRecordPermission { granted in
                continuation.resume(returning: granted)
            }
        }
    }
}
