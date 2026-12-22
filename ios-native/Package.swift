// swift-tools-version:5.9
import PackageDescription

// Exposes only the pure-logic code (Models + Core, no UI imports) so that
// `swift test` works on a Mac or Linux without Xcode. The SwiftUI app lives in
// Sources/Olai and is built through the XcodeGen project (project.yml).
let package = Package(
    name: "Olai",
    platforms: [
        .iOS(.v17),
        .macOS(.v14),
    ],
    products: [
        .library(name: "OlaiCore", targets: ["OlaiCore"]),
    ],
    targets: [
        .target(
            name: "OlaiCore",
            path: "Sources/OlaiCore"
        ),
        .testTarget(
            name: "OlaiCoreTests",
            dependencies: ["OlaiCore"],
            path: "Tests/OlaiCoreTests",
            resources: [.copy("Fixtures")]
        ),
    ]
)
