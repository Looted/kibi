import 'package:x/x.dart';

typedef Name = String;
typedef void Callback(int x);
const limit = 10;
var counter = 0, other = 1;
external int ext;

int top(int a, {String? b}) {
  var local = 1;
  void inner() {}
  return a;
}
String get title => '';
set title(String v) {}
external void native();

abstract class Greeter {
  String greet(String name);
  String get greeting;
}

mixin Walks on Greeter {
  void walk() {}
}

class User extends Base with Walks implements Greeter {
  static const tag = 'u';
  final int id;
  String? name;
  User(this.id);
  User.named(this.id);
  const User.constant() : id = 0;
  factory User.fromJson(Map<String, dynamic> j) => User(1);
  factory User.redirect() = User.named;
  String get greeting => 'hi';
  set greeting(String v) {}
  @override
  String greet(String n) {
    return n;
  }
  static User create() => User(1);
  User operator +(User o) => o;
}

enum Color {
  red,
  green;

  int hex() => 0;
}
extension StringX on String {
  String shout() => toUpperCase();
}
extension<T> on List<T> {
  int get twice => length * 2;
}
extension type Id(int value) {
  Id.zero() : this(0);
}
class Alias = Object with Walks;
