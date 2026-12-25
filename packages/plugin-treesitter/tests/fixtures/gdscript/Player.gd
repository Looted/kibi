@tool
class_name Player
extends CharacterBody2D

signal died
signal health_changed(old_value: int, new_value: int)

enum State { IDLE, RUNNING }
enum { ANON_A, ANON_B }

const MAX_HEALTH := 100
const Bullet = preload("res://bullet.tscn")

@export var speed: float = 200.0
var health: int = MAX_HEALTH:
	set(value):
		health = value
	get:
		return health

func _init() -> void:
	pass

static func clamp_health(value: int, limit: int = MAX_HEALTH) -> int:
	return min(value, limit)

func take_damage(amount: int) -> void:
	const LOCAL := 1
	var on_done = func(x: int): return x * 2
	var named = func helper(): pass
	health -= amount

class Inventory extends RefCounted:
	const SIZE = 10
	signal changed
	enum Slot { A }
	var items := []

	func _init(size: int = 1):
		pass

	static func empty() -> Inventory:
		return Inventory.new()

	class Item:
		func use():
			pass

@rpc("any_peer")
func sync_state() -> void:
	pass

@abstract func abstract_thing() -> void
