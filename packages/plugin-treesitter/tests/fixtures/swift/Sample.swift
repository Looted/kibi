import Foundation

typealias Name = String
let limit = 10
var counter: Int = 0
let (a, b) = (1, 2)

protocol Greeter: AnyObject {
    associatedtype Item
    var greeting: String { get }
    func greet(_ name: String) -> String
    init(name: String)
    subscript(index: Int) -> String { get }
}

struct User {
    let id: Int
    var name: String, age: Int
    var full: String { name }
    static let shared = User(id: 1, name: "a", age: 2)
    init(id: Int, name: String, age: Int) { let local = 1 }
    init?(raw: String) { nil }
    deinit {}
    subscript(i: Int) -> Int { i }
    subscript(s: String) -> Int { 0 }
    func greet(_ name: String) -> String {
        var x = 1
        func inner() {}
        return name
    }
    mutating func rename(to name: String) {}
    static func == (lhs: User, rhs: User) -> Bool { true }
    class Nested { func go() {} }
}

final class Box<T> { var value: T? }
enum Color: Int {
    case red = 1, green
    func hex() -> Int { 0 }
}
actor Counter { func inc() {} }
extension User: Greeter {
    var short: String { "x" }
}
extension Array where Element == Int { func total() -> Int { 0 } }
extension Foo.Bar { func baz() {} }
public func topLevel(a: Int, b: String = "", rest: Int...) async throws {}
#if DEBUG
func debugOnly() {}
#endif
