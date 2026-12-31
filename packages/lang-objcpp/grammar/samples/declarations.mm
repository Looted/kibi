#import <X.h>
#include <string>
namespace app {
class Shared { public: void run(int x); void run(const std::string &s); };
struct Point { int x; };
template <typename T> T clamp(T v) { return v; }
}
void app::Shared::run(int x) {}
@interface Bridge : NSObject <Delegate> {
  app::Shared _shared;
}
@property (nonatomic, getter=isOn) BOOL on;
- (void)add:(std::vector<int>)items to:(id)target MY_UNREAD;
+ (instancetype)shared;
- (void)shared;
@end
@implementation Bridge
- (BOOL)isOn { auto f = [=]() { return [self run:@{@"a": @1}]; }; return YES; }
- (void)add:(std::vector<int>)items to:(id)target {}
+ (instancetype)shared { return nil; }
- (void)shared {}
@end
extern "C" void helper(void) {}
#if DEBUG
static void onlyDebug() {}
#else
static void onlyRelease() {}
#endif
typedef NS_ENUM(NSInteger, Kind) { KindA };
enum class Mode : int { A };
@implementation Instances
S::operator bool() const { return true; }
static_assert(sizeof(int) == 4, "x");
namespace fs = std::filesystem;
extern template class Box<int>;
extern template void f<int>(int);
asm("nop");
@end
