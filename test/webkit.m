// Plays the built page in WebKit, the engine inside Safari, opened from disk. macOS only.
// clang -fobjc-arc -framework Cocoa -framework WebKit test/webkit.m -o test/out/webkit && test/out/webkit first-silicon.html test/webkit.js [screenshot.png]
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
@interface Run : NSObject <WKNavigationDelegate> @end
@implementation Run
- (void)webView:(WKWebView *)w didFinishNavigation:(WKNavigation *)n {
  NSArray *a = NSProcessInfo.processInfo.arguments; NSString *js = [NSString stringWithContentsOfFile:a[2] encoding:NSUTF8StringEncoding error:nil];
  [w callAsyncJavaScript:js arguments:@{} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:^(id r, NSError *e) {
    printf("%s\n", [[NSString stringWithFormat:@"%@", e ?: r] UTF8String]); if (a.count < 4) exit(0);
    [w takeSnapshotWithConfiguration:nil completionHandler:^(NSImage *i, NSError *e2) { [[[NSBitmapImageRep imageRepWithData:i.TIFFRepresentation] representationUsingType:NSBitmapImageFileTypePNG properties:@{}] writeToFile:a[3] atomically:YES]; exit(0); }];
  }];
}
@end
int main(void) { @autoreleasepool {
  NSApplication *app = NSApplication.sharedApplication; app.activationPolicy = NSApplicationActivationPolicyProhibited;
  WKWebViewConfiguration *c = [WKWebViewConfiguration new]; c.websiteDataStore = WKWebsiteDataStore.nonPersistentDataStore;
  [c.userContentController addUserScript:[[WKUserScript alloc] initWithSource:@"window.bad=[];addEventListener('error',e=>bad.push(e.message));addEventListener('unhandledrejection',e=>bad.push(String(e.reason)))" injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
  WKWebView *v = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, 1366, 820) configuration:c]; Run *r = [Run new]; v.navigationDelegate = r;
  NSURL *u = [NSURL fileURLWithPath:NSProcessInfo.processInfo.arguments[1]]; [v loadFileURL:u allowingReadAccessToURL:u];
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 90 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{ printf("FAIL timed out\n"); exit(1); }); [app run];
} }
