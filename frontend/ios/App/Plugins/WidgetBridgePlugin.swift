import Capacitor
import Foundation
import WidgetKit

/// JS → 위젯 데이터 전달, 위젯에서 누른 '완료'를 JS 로 회수.
@objc(WidgetBridgePlugin)
public class WidgetBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetBridgePlugin"
    public let jsName = "WidgetBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setData", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumePending", returnType: CAPPluginReturnPromise),
    ]

    @objc func setData(_ call: CAPPluginCall) {
        guard let json = call.getString("json") else {
            call.reject("json 값이 필요합니다")
            return
        }
        AppGroup.defaults?.set(json, forKey: AppGroup.widgetDataKey)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    @objc func consumePending(_ call: CAPPluginCall) {
        let keys = AppGroup.defaults?.stringArray(forKey: AppGroup.pendingDoneKey) ?? []
        AppGroup.defaults?.removeObject(forKey: AppGroup.pendingDoneKey)
        call.resolve(["keys": keys])
    }
}
