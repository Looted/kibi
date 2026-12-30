// What does not parse is read the same way by both encodings.
@interface Broken : NSObject
- (void)run MY_MACRO(1);
RCT_EXPORT_METHOD(go : (int)x) {}
class Half { void (
@end
template <typename T, int N = sizeof(T)> struct S : T<N> { using T::T; };
auto [a, b] = std::make_pair(^(int x) { return x; }, @[ @1, @"two" ]);
