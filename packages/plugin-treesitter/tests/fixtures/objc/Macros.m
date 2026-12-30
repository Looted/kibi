@implementation Module
RCT_EXPORT_MODULE()
EX_REGISTER_MODULE();
RCT_EXPORT_VIEW_PROPERTY(title, NSString)
RCT_EXPORT_VIEW_PROPERTY(value, NSString)
RCT_NOT_IMPLEMENTED(-(instancetype)init)

- (void)first {}

RCT_EXPORT_METHOD(add:(NSString *)name done:(RCTResponseSenderBlock)done)
{
  done(@[]);
}

- (void)second {}
@end

@implementation Converters (Location)
RCT_CONVERTER(Degrees, Degrees, doubleValue);
RCT_CONVERTER(Distance, Distance, doubleValue);

+ (id)location:(id)json
{
  return json;
}
@end

static void last(void) {}
