package com.acme.app

import kotlin.math.max

typealias Name = String

const val LIMIT = 10
var counter: Int = 0
val String.shout: String get() = uppercase()

interface Greeter {
    val greeting: String
    fun greet(name: String): String
}

data class User(val id: Int, var name: String, extra: Int) : Greeter {
    override val greeting: String = "hi"
    private val cache by lazy {
        mutableMapOf<Int, String>()
    }
    val (a, b) = Pair(1, 2)

    constructor(id: Int) : this(id, "x", 0)

    init {
        val local = 1
    }

    override fun greet(name: String): String {
        val inner = 1
        fun helper() = 2
        return "$greeting $name"
    }

    companion object {
        const val TAG = "User"
        fun create(): User = User(1)
    }

    object Nested {
        fun go() = Unit
    }

    inner class Inner {
        fun String?.x() = 1
    }
}

class Factory {
    companion object Builder
}

object Registry {
    fun register(user: User) = Unit
    fun register(user: User, force: Boolean = false) = Unit
}

enum class Color(val rgb: Int) {
    RED(1),
    GREEN(2);

    fun hex() = rgb
}

sealed class Shape {
    data object Empty : Shape()
    class Circle(val r: Double) : Shape()
}

fun interface Predicate {
    fun test(x: Int): Boolean
}
