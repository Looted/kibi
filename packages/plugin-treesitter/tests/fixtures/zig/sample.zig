const std = @import("std");
pub const Id = u32;
pub const limit: u32 = 10;
var counter: u32 = 0;
var State = struct { n: u8 };
const Alias = Id;
pub const Point = struct {
    x: f32,
    origin: struct { fn hidden() void {} },
    pub fn len(self: Point) f32 {
        const t = 1;
        return self.x;
    }
    pub const Inner = union(enum) {
        a: u8,
        pub fn f() void {}
    };
    test "len" {}
};
const Color = enum {
    red,
    pub fn hex(self: Color) u8 {
        return 0;
    }
};
const Op = opaque {
    pub fn g() void {}
};
const Err = error{ A, B };
const Fn = *const fn (u8) void;
const Arr = [4]u8;
const Slice = []const u8;
const Opt = ?*Point;
const Result = anyerror!u8;
pub fn main() !void {
    const S = struct {
        fn inner() void {}
    };
}
fn List(comptime T: type) type {
    return struct {
        items: []T,
        pub fn push(self: *@This(), item: T) void {}
    };
}
extern fn puts(s: [*c]const u8) c_int;
test "adds" {
    const Local = struct { n: u8 };
}
test add {}
comptime {
    const hidden = struct { n: u8 };
}
