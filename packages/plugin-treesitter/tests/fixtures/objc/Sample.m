#import <Foundation/Foundation.h>
NS_ASSUME_NONNULL_BEGIN
@class Store, Session;
@protocol Cache;

typedef NS_ENUM(NSInteger, Kind) { KindA, KindB };
typedef NS_OPTIONS(NSUInteger, Option) { OptionA = 1 << 0 };
typedef NS_CLOSED_ENUM(NSInteger, Side) { SideLeft };
typedef void (^Done)(NSError *_Nullable error);
struct Point { int x; };

@protocol Delegate <NSObject>
- (void)done:(id)sender;
@optional
- (void)maybe;
@end

API_AVAILABLE(ios(13.0))
@interface Thing<__covariant T> : NSObject <Delegate> {
  int _count;
}
@property (nonatomic, copy) NSString *name NS_SWIFT_NAME(title);
@property (nonatomic) void (^block)(void);
@property (nonatomic) int count, total;
+ (instancetype)make;
- (instancetype)make;
+ (instancetype)shared;
@property (nonatomic) id shared;
- (void)add:(int)x to:(id)y API_AVAILABLE(ios(14.0));
- (instancetype)init NS_DESIGNATED_INITIALIZER;
@end

@interface Thing ()
- (void)hidden;
@end

@implementation Thing
- (NSString *)name { return _name; }
#if DEBUG
- (void)trace {}
#else
- (void)quiet {}
#endif
+ (instancetype)make { return nil; }
- (instancetype)make { return self; }
- (void)add:(int)x to:(id)y {
  @try {
    for (id item in y) { [item use]; }
  } @finally {}
}
- (void):(int)a :(int)b {}
@end

@implementation Thing (Extra)
- (void)more {}
@end

static int helper(int a) { return a; }
NS_ASSUME_NONNULL_END
