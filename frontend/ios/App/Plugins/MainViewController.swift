import Capacitor
import UIKit

/// 앱 내부(로컬) 플러그인 등록. Main.storyboard 의 루트 뷰컨트롤러 클래스가 이 클래스를 가리킨다.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(WidgetBridgePlugin())
        bridge?.registerPluginInstance(StorePlugin())
    }
}
