import Capacitor
import Foundation
import StoreKit

/// StoreKit 2 인앱 결제(비소모성 '프리미엄'). 영수증 검증은 StoreKit 2 의 기기 내 서명 검증(VerificationResult)을 사용.
@objc(StorePlugin)
public class StorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StorePlugin"
    public let jsName = "Store"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "entitlements", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
    ]
    private var updates: Task<Void, Never>?

    override public func load() {
        // 앱 밖(다른 기기·가족 공유·승인 대기 후 승인)에서 완료된 거래를 받아 마무리
        updates = Task.detached {
            for await result in Transaction.updates {
                if case .verified(let t) = result { await t.finish() }
            }
        }
    }

    deinit { updates?.cancel() }

    @objc func products(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self) ?? []
        Task {
            do {
                let list = try await Product.products(for: ids)
                call.resolve(["products": list.map { ["id": $0.id, "displayName": $0.displayName, "displayPrice": $0.displayPrice, "description": $0.description] }])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else {
            call.reject("상품 ID 가 필요합니다")
            return
        }
        Task {
            do {
                guard let product = try await Product.products(for: [id]).first else {
                    call.reject("상품을 찾을 수 없습니다(App Store Connect 등록 확인)")
                    return
                }
                switch try await product.purchase() {
                case .success(let verification):
                    guard case .verified(let t) = verification else {
                        call.reject("구매 검증에 실패했습니다")
                        return
                    }
                    await t.finish()
                    call.resolve(["status": "purchased"])
                case .pending:
                    call.resolve(["status": "pending"])
                case .userCancelled:
                    call.resolve(["status": "cancelled"])
                @unknown default:
                    call.resolve(["status": "cancelled"])
                }
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    private func currentIDs() async -> [String] {
        var ids: [String] = []
        for await r in Transaction.currentEntitlements {
            if case .verified(let t) = r, t.revocationDate == nil { ids.append(t.productID) }
        }
        return ids
    }

    @objc func entitlements(_ call: CAPPluginCall) {
        Task { call.resolve(["ids": await currentIDs()]) }
    }

    @objc func restore(_ call: CAPPluginCall) {
        Task {
            try? await AppStore.sync()
            call.resolve(["ids": await currentIDs()])
        }
    }
}
