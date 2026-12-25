package com.acme

package app {
  object InPackage
}

type Name = String
val limit = 10
var counter: Int = 0
val (a, b) = (1, 2)
val c, d = 3
var e, f = 4
var (g, h) = (5, 6)
def top(x: Int): Int = {
  val local = 1
  def inner() = 2
  x
}
given ord: Ordering[Int] = ???
given Ordering[String] = ???

trait Greeter {
  val greeting: String
  var mood: Int
  def greet(name: String): String
  type Out
}

case class User(id: Int, name: String) extends Greeter {
  val greeting = "hi"
  def greet(name: String) = name
  def greet(name: Int) = ""
  def +(o: User): User = o
  def zip(a: Int)(b: String) = a
  class Inner {
    def x = 1
  }
}
object User {
  def apply(): User = ???
}
class Plain(val a: Int, var b: Int, c: Int) {
  def this() = this(1, 2, 3)
}
enum Color {
  case Red, Green
  def hex = 0
}
extension (s: String) def shout: String = s
extension (i: Int) {
  def twice = i * 2
}
package object util {
  def u = 1
}
object Main {
  def main(args: Array[String]): Unit = {
    val x = new Greeter { val greeting = "" }
    list.foreach { y => val z = y }
  }
}
