import UIKit
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // Called when the app was launched with a url. Feel free to add additional processing here,
        // but if you want the App API to support tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        // Called when the app was launched with an activity, including Universal Links.
        // Feel free to add additional processing here, but if you want the App API to support
        // tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

}


// MARK: - Ritaglio del capo con Apple Vision (gratuito, sul dispositivo, iOS 17+)
import Vision
import CoreImage

@objc(SubjectLiftPlugin)
public class SubjectLiftPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SubjectLiftPlugin"
    public let jsName = "SubjectLift"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cutout", returnType: CAPPluginReturnPromise)
    ]

    @objc func isAvailable(_ call: CAPPluginCall) {
        if #available(iOS 17.0, *) {
            call.resolve(["available": true])
        } else {
            call.resolve(["available": false])
        }
    }

    @objc func cutout(_ call: CAPPluginCall) {
        guard #available(iOS 17.0, *) else { call.reject("Richiede iOS 17"); return }
        guard let b64 = call.getString("image"),
              let data = Data(base64Encoded: b64),
              let source = UIImage(data: data) else {
            call.reject("Immagine non valida"); return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                // porta l'immagine "dritta" (orientamento EXIF applicato) prima di analizzarla
                let format = UIGraphicsImageRendererFormat.default()
                format.scale = 1
                let upright = UIGraphicsImageRenderer(size: source.size, format: format).image { _ in
                    source.draw(in: CGRect(origin: .zero, size: source.size))
                }
                guard let cg = upright.cgImage else { call.reject("Immagine non leggibile"); return }
                let request = VNGenerateForegroundInstanceMaskRequest()
                let handler = VNImageRequestHandler(cgImage: cg, options: [:])
                try handler.perform([request])
                guard let result = request.results?.first, !result.allInstances.isEmpty else {
                    call.reject("Nessun soggetto trovato"); return
                }
                let pixels = try result.generateMaskedImage(ofInstances: result.allInstances, from: handler, croppedToInstancesExtent: false)
                let ci = CIImage(cvPixelBuffer: pixels)
                guard let png = CIContext().pngRepresentation(of: ci, format: .RGBA8, colorSpace: CGColorSpaceCreateDeviceRGB()) else {
                    call.reject("Ritaglio non riuscito"); return
                }
                call.resolve(["image": png.base64EncodedString()])
            } catch {
                call.reject("Ritaglio non riuscito: \(error.localizedDescription)")
            }
        }
    }
}

class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(SubjectLiftPlugin())
    }
}
